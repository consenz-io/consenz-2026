import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { verifyGroupMembership } from '../../shared/documentAuth.ts';

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { groupId, email } = await req.json();

    if (!groupId || !email) {
      return Response.json({ error: 'Missing or invalid parameters' }, { status: 400 });
    }

    // Strict email validation — prevents malformed recipients being used as a relay
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return Response.json({ error: 'Invalid email address' }, { status: 400 });
    }

    // Restrict recipients to registered app users — prevents using the app's
    // verified sending domain to deliver invitation emails to arbitrary
    // external addresses (spam/relay abuse). To invite someone who is not yet
    // an app user, use the platform's user invite mechanism instead.
    const normalizedEmail = email.trim().toLowerCase();
    // Look up just this address instead of loading every account: the old
    // version read up to 10,000 user records on every invitation.
    const matchingUsers = await base44.asServiceRole.entities.User.filter({
      email: { $in: [email.trim(), normalizedEmail] },
    });
    const recipientUser = matchingUsers.find(u => u.email?.toLowerCase().trim() === normalizedEmail);
    if (!recipientUser) {
      return Response.json({ error: 'Recipient is not a registered app user. Use the platform invite mechanism to invite new users.' }, { status: 403 });
    }

    // Rate limit: max 5 invitations per user per hour and max 10 per day —
    // prevents open mail relay abuse from the app's verified sender domain.
    // Any registered user can create a group (Group create RLS is open) and
    // thereby become its creator, so the authorization check alone is not
    // sufficient to prevent relay abuse.
    const now = Date.now();
    const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString();
    const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const recentInvites = await base44.asServiceRole.entities.GroupInvitation.filter(
      { invitedBy: user.id }, '-created_date', 30
    );
    const hourlyCount = recentInvites.filter(i => i.created_date && i.created_date >= oneHourAgo).length;
    if (hourlyCount >= 5) {
      return Response.json({ error: 'Rate limit exceeded: max 5 invitations per hour' }, { status: 429 });
    }
    const dailyCount = recentInvites.filter(i => i.created_date && i.created_date >= oneDayAgo).length;
    if (dailyCount >= 10) {
      return Response.json({ error: 'Rate limit exceeded: max 10 invitations per day' }, { status: 429 });
    }

    // Per-group daily cap: max 5 invitations per group per day — prevents
    // targeting one group's members with a flood of invitation emails.
    const recentGroupInvites = await base44.asServiceRole.entities.GroupInvitation.filter(
      { groupId }, '-created_date', 10
    );
    const groupDailyCount = recentGroupInvites.filter(i => i.created_date && i.created_date >= oneDayAgo).length;
    if (groupDailyCount >= 5) {
      return Response.json({ error: 'Rate limit exceeded: max 5 invitations per group per day' }, { status: 429 });
    }

    // Fetch the group from the server — do not trust client-supplied group
    // identity or name. This both validates the groupId and gives a trusted
    // group name for the email body (preventing HTML injection via groupName).
    const group = await base44.asServiceRole.entities.Group.get(groupId).catch(() => null);
    if (!group) {
      return Response.json({ error: 'Group not found' }, { status: 404 });
    }

    // Authorization: only system admins, the group creator, or an existing
    // member/admin of the group may send invitations for it.
    const isSystemAdmin = user.role === 'admin';
    const isGroupCreator = group.created_by_id === user.id;
    let isAuthorized = isSystemAdmin || isGroupCreator;
    if (!isAuthorized) {
      const { isAdmin } = await verifyGroupMembership(base44, group, user);
      isAuthorized = isAdmin;
    }
    if (!isAuthorized) {
      return Response.json({ error: 'Forbidden: only group admins can send invitations' }, { status: 403 });
    }

    const groupName = group.name;

    // Generate a cryptographically-secure invitation token (128-bit UUID).
    // Math.random() is not cryptographically secure and was predictable.
    const token = crypto.randomUUID();

    // If a pending invitation already exists for this email, refresh its token
    // so the new link works (re-invite flow). Otherwise create a new record.
    const existingInvites = await base44.asServiceRole.entities.GroupInvitation.filter({ groupId, email });
    const pendingInvite = existingInvites.find(i => i.status === 'pending');
    if (pendingInvite) {
      await base44.asServiceRole.entities.GroupInvitation.update(pendingInvite.id, { token, invitedBy: user.id });
    } else {
      await base44.asServiceRole.entities.GroupInvitation.create({
        groupId,
        email,
        invitedBy: user.id,
        token,
        status: 'pending'
      });
    }

    // Derive the invitation link base from a trusted server-side constant only.
    // The client-supplied appUrl is ignored — an attacker could otherwise point
    // the "Join" button at a phishing page from the app's verified sender domain.
    const baseUrl = 'https://consenz.net';
    // Opens the public invitation page; the token joins the recipient once they sign in.
    const inviteUrl = `${baseUrl}/invite?type=group&id=${groupId}&token=${token}`;
    // The invitation is written in the recipient's saved notification language,
    // not the sender's UI language. English is the app default.
    const lang = ['he', 'ar', 'en'].includes(recipientUser.preferredLanguage) ? recipientUser.preferredLanguage : 'en';
    const isRTL = lang === 'he' || lang === 'ar';
    const senderName = user.full_name || (lang === 'he' ? 'מישהו' : lang === 'ar' ? 'شخص ما' : 'Someone');
    const safeGroupName = escapeHtml(groupName);
    const safeSenderName = escapeHtml(senderName);

    const emailContent = {
      he: {
        subject: `הוזמנת להצטרף לקבוצה "${groupName}" ב-Consenz`,
        title: 'הוזמנת להצטרף לקבוצה!',
        body: `${safeSenderName} הזמין אותך להצטרף לקבוצה <strong>"${safeGroupName}"</strong> בפלטפורמת Consenz.`,
        cta: 'לחץ על הכפתור למטה כדי לקבל את ההזמנה:',
        button: 'הצטרפות לקבוצה',
        fallback: 'אם הכפתור לא עובד, העתק את הקישור:',
      },
      ar: {
        subject: `تمت دعوتك للانضمام إلى مجموعة "${groupName}" في Consenz`,
        title: 'تمت دعوتك للانضمام إلى المجموعة!',
        body: `قام ${safeSenderName} بدعوتك للانضمام إلى مجموعة <strong>"${safeGroupName}"</strong> على منصة Consenz.`,
        cta: 'انقر على الزر أدناه لقبول الدعوة:',
        button: 'الانضمام إلى المجموعة',
        fallback: 'إذا لم يعمل الزر، انسخ الرابط:',
      },
      en: {
        subject: `You've been invited to join the group "${groupName}" on Consenz`,
        title: "You've been invited to join a group!",
        body: `${safeSenderName} has invited you to join the group <strong>"${safeGroupName}"</strong> on the Consenz platform.`,
        cta: 'Click the button below to accept the invitation:',
        button: 'Join the Group',
        fallback: "If the button doesn't work, copy the link:",
      },
    };

    const c = emailContent[lang] || emailContent['en'];
    const dir = isRTL ? 'rtl' : 'ltr';
    const textAlign = isRTL ? 'right' : 'left';

    // Route through Core.SendEmail — the platform's content screening and
    // recipient-hygiene provide anti-abuse controls that direct Resend API
    // calls bypass, preventing the verified sender domain from being used
    // as an open mail relay to arbitrary external addresses.
    const emailHtml = `
      <div dir="${dir}" style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; text-align: ${textAlign};">
        <h2 style="color: #1e40af;">${c.title}</h2>
        <p>${c.body}</p>
        <p>${c.cta}</p>
        <a href="${inviteUrl}" 
           style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
          ${c.button}
        </a>
        <p style="color: #64748b; font-size: 14px;">${c.fallback} <br/><a href="${inviteUrl}">${inviteUrl}</a></p>
      </div>
    `;

    await base44.asServiceRole.integrations.Core.SendEmail({
      to: recipientUser.email,
      subject: c.subject,
      body: emailHtml,
      from_name: 'Consenz',
      category: 'transactional',
    });

    return Response.json({ success: true });

  } catch (error) {
    console.error('[sendGroupInvitation] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});