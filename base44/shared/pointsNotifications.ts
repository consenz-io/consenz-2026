import { buildTranslations } from './notificationTranslations.ts';

/**
 * Tell a user they received points — either from another user's transfer or
 * from a document admin's grant. A notification failure never undoes the
 * points movement, so it is logged and swallowed here.
 */
export async function notifyPointsReceived(serviceBase44, { userId, amount, giverName, kind }) {
  const isGrant = kind === 'grant';
  const translations = buildTranslations(
    isGrant ? 'pointsGrantedTitle' : 'pointsReceivedTitle',
    isGrant ? 'pointsGrantedMessage' : 'pointsReceivedMessage',
    { name: giverName || '', points: String(amount) }
  );

  try {
    await serviceBase44.entities.Notification.create({
      userId,
      type: isGrant ? 'points_granted' : 'points_received',
      title: translations.en.title,
      message: translations.en.message,
      translations,
      actionUrl: '/Profile',
      read: false,
    });
  } catch (error) {
    console.error('[notifyPointsReceived] Failed:', error?.message || error);
  }
}