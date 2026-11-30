import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Mail, CheckCircle, AlertCircle, Link as LinkIcon, Copy } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";
import { buildInviteUrl } from "@/components/share/shareLinks";

export default function InviteMemberDialog({ groupId, groupName, isOpen, onClose }) {
  const { t, isRTL, language } = useLanguage();
  const queryClient = useQueryClient();
  const [inviteToken, setInviteToken] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState('');
  const [inviteMode, setInviteMode] = useState('email'); // 'email' or 'link'

  const sendEmailInviteMutation = useMutation({
    mutationFn: async (emailAddress) => {
      try {
        const response = await base44.functions.invoke('sendGroupInvitation', {
          groupId,
          email: emailAddress,
          groupName,
          language,
          appUrl: window.location.origin
        });

        if (!response.data.success) {
          throw new Error(response.data.error || 'Failed to send invitation');
        }

        return response.data;
      } catch (err) {
        const serverMsg = err?.response?.data?.error || err?.data?.error || err?.message;
        throw new Error(serverMsg || 'Failed to send invitation');
      }
    },
    onSuccess: () => {
      setError(null);
      setEmail('');
      queryClient.invalidateQueries({ queryKey: ['groupInvitations', groupId] });
    },
    onError: (err) => {
      setError(err.message || (language === 'he' ? 'שגיאה בשליחת ההזמנה' : language === 'ar' ? 'خطأ في إرسال الدعوة' : 'Error sending invitation'));
    },
  });

  const generateInviteMutation = useMutation({
    mutationFn: async () => {
      const currentUser = await base44.auth.me();
      
      // Generate unique token using cryptographically secure randomUUID
      const token = crypto.randomUUID();
      
      // Set expiry to 7 days from now
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      
      // Create invitation record
      await base44.entities.GroupInvitation.create({
        groupId,
        email: '',
        invitedBy: currentUser.id,
        token,
        status: 'pending',
        expiresAt
      });
      
      return token;
    },
    onSuccess: (token) => {
      setInviteToken(token);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['groupInvitations', groupId] });
    },
    onError: (err) => {
      setError(err.message || (language === 'he' ? 'שגיאה ביצירת קישור' : language === 'ar' ? 'خطأ في إنشاء الرابط' : 'Error creating link'));
    },
  });

  // The link opens the public invitation page, which explains the group and
  // then joins the visitor through the token once they are signed in.
  const inviteUrl = inviteToken ? buildInviteUrl('group', groupId, inviteToken) : '';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendEmail = () => {
    if (!email || !email.includes('@')) {
      setError(language === 'he' ? 'נא להזין כתובת אימייל תקינה' : language === 'ar' ? 'يرجى إدخال عنوان بريد إلكتروني صحيح' : 'Please enter a valid email address');
      return;
    }
    sendEmailInviteMutation.reset();
    setError(null);
    sendEmailInviteMutation.mutate(email);
  };

  const handleClose = () => {
    setInviteToken(null);
    setError(null);
    setCopied(false);
    setEmail('');
    setInviteMode('email');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {language === 'he' ? 'הזמן חבר חדש' : language === 'ar' ? 'دعوة عضو جديد' : 'Invite New Member'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Mode selector */}
          <div className="flex gap-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setInviteMode('email')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                inviteMode === 'email'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className={`w-4 h-4 inline ${isRTL ? 'ml-2' : 'mr-2'}`} />
              {language === 'he' ? 'שליחה למייל' : language === 'ar' ? 'إرسال بالبريد' : 'Send by Email'}
            </button>
            <button
              type="button"
              onClick={() => setInviteMode('link')}
              className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                inviteMode === 'link'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LinkIcon className={`w-4 h-4 inline ${isRTL ? 'ml-2' : 'mr-2'}`} />
              {language === 'he' ? 'יצירת קישור' : language === 'ar' ? 'إنشاء رابط' : 'Create Link'}
            </button>
          </div>

          {inviteMode === 'email' ? (
            <>
              <p className="text-sm text-slate-600">
                {language === 'he' 
                  ? 'הזן כתובת אימייל ושלח הזמנה ישירה. ההזמנה תכלול קישור להצטרפות לקבוצה.'
                  : language === 'ar'
                  ? 'أدخل عنوان البريد الإلكتروني وأرسل دعوة مباشرة. ستتضمن الدعوة رابطاً للانضمام إلى المجموعة.'
                  : 'Enter an email address to send a direct invitation. The invitation will include a link to join the group.'}
              </p>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {sendEmailInviteMutation.isSuccess && (
                <Alert className="bg-green-50 border-green-200">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <AlertDescription className="text-green-800">
                    {language === 'he' ? 'ההזמנה נשלחה בהצלחה!' : language === 'ar' ? 'تم إرسال الدعوة بنجاح!' : 'Invitation sent successfully!'}
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">
                  {language === 'he' ? 'כתובת אימייל' : language === 'ar' ? 'عنوان البريد الإلكتروني' : 'Email Address'}
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={language === 'he' ? 'example@email.com' : 'example@email.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={sendEmailInviteMutation.isPending}
                  dir="ltr"
                />
              </div>

              <Button
                onClick={handleSendEmail}
                disabled={sendEmailInviteMutation.isPending || !email}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600"
              >
                <Mail className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                {sendEmailInviteMutation.isPending 
                  ? (language === 'he' ? 'שולח...' : language === 'ar' ? 'جارٍ الإرسال...' : 'Sending...') 
                  : (language === 'he' ? 'שלח הזמנה' : language === 'ar' ? 'إرسال الدعوة' : 'Send Invitation')}
              </Button>
            </>
          ) : !inviteToken ? (
            <>
              <p className="text-sm text-slate-600">
                {language === 'he' 
                  ? 'צור קישור הזמנה שתוכל לשתף עם אנשים. כל מי שנרשם דרך הקישור יתווסף אוטומטית לקבוצה.'
                  : language === 'ar'
                  ? 'أنشئ رابط دعوة لمشاركته مع الآخرين. سيُضاف تلقائياً كل من يسجّل عبر هذا الرابط إلى المجموعة.'
                  : 'Create an invitation link to share with others. Anyone who signs up through this link will automatically be added to the group.'}
              </p>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                onClick={() => generateInviteMutation.mutate()}
                disabled={generateInviteMutation.isPending}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600"
              >
                <LinkIcon className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                {generateInviteMutation.isPending 
                  ? (language === 'he' ? 'יוצר...' : language === 'ar' ? 'جارٍ الإنشاء...' : 'Creating...') 
                  : (language === 'he' ? 'צור קישור הזמנה' : language === 'ar' ? 'إنشاء رابط الدعوة' : 'Create Invitation Link')}
              </Button>
            </>
          ) : (
            <>
              <Alert className="bg-green-50 border-green-200">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800">
                  {language === 'he' ? 'קישור ההזמנה נוצר בהצלחה!' : language === 'ar' ? 'تم إنشاء رابط الدعوة بنجاح!' : 'Invitation link created successfully!'}
                </AlertDescription>
              </Alert>

              <div className="space-y-2">
                <Label>
                  {language === 'he' ? 'קישור ההזמנה' : language === 'ar' ? 'رابط الدعوة' : 'Invitation Link'}
                </Label>
                <div className="flex gap-2">
                  <Input
                    value={inviteUrl}
                    readOnly
                    className="flex-1"
                    dir="ltr"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyLink}
                  >
                    {copied ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-slate-500">
                  {language === 'he' 
                    ? 'העתק את הקישור ושלח אותו למי שתרצה להזמין'
                    : language === 'ar'
                    ? 'انسخ هذا الرابط وأرسله إلى من تريد دعوته'
                    : 'Copy this link and send it to anyone you want to invite'}
                </p>
              </div>
            </>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant={inviteToken ? "default" : "outline"}
              onClick={handleClose}
            >
              {inviteToken 
                ? (language === 'he' ? 'סיום' : language === 'ar' ? 'إنهاء' : 'Done')
                : (language === 'he' ? 'ביטול' : language === 'ar' ? 'إلغاء' : 'Cancel')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}