import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams, useLocation, Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, Mail, Shield, Sparkles, FileText, CheckCircle, AlertCircle, Edit2, Save, X, Linkedin, Twitter, Facebook, Instagram, Globe, ArrowRight, MessageSquare, ThumbsUp, Bell } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/LanguageContext";
import PageHeader from "../components/PageHeader";
import { formatLocalDate } from "@/components/utils/dateFormatter";
import { useProfileActivity } from "@/components/profile/useProfileActivity";
import ProfileActivityTabs from "@/components/profile/ProfileActivityTabs";
import EmailPreferences from "@/components/profile/EmailPreferences";
import DeleteAccountCard from "@/components/profile/DeleteAccountCard";
import PointsHistoryList from "@/components/profile/PointsHistoryList";
import PointsTransferCard from "@/components/profile/PointsTransferCard";
import ProfileBadges from "@/components/profile/ProfileBadges";
import { userProfileCache } from "@/components/utils/cache";

export default function Profile() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { t, isRTL, language } = useLanguage();
  const [searchParams] = useSearchParams();
  const viewUserId = searchParams.get('userId');
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showPointsHistory, setShowPointsHistory] = useState(false);
  const [activeTab, setActiveTab] = useState('accepted');
  const [showNameChangeWarning, setShowNameChangeWarning] = useState(false);

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false
  });

  // For viewing other users' profiles, use UserPublicProfile (public access)
  const { data: viewUserProfile, isLoading: viewUserProfileLoading } = useQuery({
    queryKey: ['viewUserProfile', viewUserId],
    queryFn: () => base44.entities.UserPublicProfile.filter({ userId: viewUserId }).then((profiles) => profiles[0]),
    enabled: !!viewUserId
  });

  // Try to get full User data only if viewing your own profile
  const { data: viewUser, isLoading: viewUserLoading } = useQuery({
    queryKey: ['viewUser', viewUserId],
    queryFn: async () => {
      try {
        const users = await base44.entities.User.filter({ id: viewUserId });
        return users[0];
      } catch (error) {
        // Permission denied - user is not allowed to view this User record
        return null;
      }
    },
    enabled: !!viewUserId && !!currentUser && viewUserId === currentUser.id,
    retry: false
  });

  // For own profile, fetch UserPublicProfile to get the editable fullName.
  // full_name on the User entity is read-only and cannot be changed via updateMe,
  // so we display fullName from UserPublicProfile (which IS editable) instead.
  const { data: ownPublicProfile } = useQuery({
    queryKey: ['viewUserProfile', currentUser?.id],
    queryFn: () => base44.entities.UserPublicProfile.filter({ userId: currentUser.id }).then((profiles) => profiles[0]),
    enabled: !viewUserId && !!currentUser?.id,
  });

  // Use viewUser if available (own profile or admin), otherwise use viewUserProfile
  // Whether the current user has already used their one-time name change.
  const hasChangedName = !!ownPublicProfile?.nameChangedAt;

  const user = viewUserId ?
  viewUser || (viewUserProfile ? {
    id: viewUserProfile.userId,
    email: viewUserProfile.email,
    full_name: viewUserProfile.fullName,
    created_date: viewUserProfile.created_date,
    bio: viewUserProfile.bio,
    linkedin: viewUserProfile.linkedin,
    twitter: viewUserProfile.twitter,
    facebook: viewUserProfile.facebook,
    instagram: viewUserProfile.instagram,
    website: viewUserProfile.website
  } : null) :
  (ownPublicProfile ? { ...currentUser, full_name: ownPublicProfile.fullName || currentUser.full_name } : currentUser);
  const isOwnProfile = !viewUserId || currentUser && viewUserId === currentUser.id;
  const isLoading = viewUserId ? viewUserLoading || viewUserProfileLoading : false;

  const { data: pointsTransactions = [] } = useQuery({
    queryKey: ['pointsTransactions', user?.id],
    // Only the latest 200 entries — the balance itself comes from user.points,
    // so loading a lifetime of transactions just to render a list is wasted
    // payload and memory for long-standing users.
    queryFn: () => base44.entities.PointsTransaction.filter({ userId: user.id }, '-created_date', 200),
    // Loaded only once the history panel is opened — every profile view used to
    // download 200 transaction records that stayed collapsed behind a toggle.
    enabled: showPointsHistory && !!user?.id,
    // initialData: [] would mark the query as freshly fetched, so opening the
    // panel would show an empty history and never load the real one.
    staleTime: 60 * 1000
  });

  const { userSuggestions, userComments, acceptedSuggestions, isLoadingActivity } = useProfileActivity(user?.id);

  // Deep link from the document page — scroll to the contribution card once
  // the page has rendered and its activity data has finished loading.
  const scrolledToActivityRef = React.useRef(false);
  React.useEffect(() => {
    if (location.hash !== '#activity') {
      scrolledToActivityRef.current = false;
      return;
    }
    if (!user?.id || isLoading || isLoadingActivity) return;
    if (scrolledToActivityRef.current) return;

    const timer = setTimeout(() => {
      const el = document.getElementById('activity');
      if (!el) return;
      scrolledToActivityRef.current = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 200);
    return () => clearTimeout(timer);
  }, [location.hash, user?.id, isLoading, isLoadingActivity]);

  const [formData, setFormData] = useState({
    full_name: user?.full_name || "",
    bio: user?.bio || "",
    linkedin: user?.linkedin || "",
    twitter: user?.twitter || "",
    facebook: user?.facebook || "",
    instagram: user?.instagram || "",
    website: user?.website || ""
  });

  // Initialize form only once when user data first loads
  const formInitialized = React.useRef(false);
  React.useEffect(() => {
    if (user && !formInitialized.current) {
      formInitialized.current = true;
      setFormData({
        full_name: user.full_name || "",
        bio: user.bio || "",
        linkedin: user.linkedin || "",
        twitter: user.twitter || "",
        facebook: user.facebook || "",
        instagram: user.instagram || "",
        website: user.website || ""
      });
    }
  }, [user]);

  const updateProfileMutation = useMutation({
    mutationFn: async (data) => {
      if (!data.full_name || data.full_name.trim().length < 2) {
        throw new Error(t('displayNameMinLength'));
      }

      // Update main user profile
      await base44.auth.updateMe({
        full_name: data.full_name.trim(),
        bio: data.bio?.trim() || "",
        linkedin: data.linkedin?.trim() || "",
        twitter: data.twitter?.trim() || "",
        facebook: data.facebook?.trim() || "",
        instagram: data.instagram?.trim() || "",
        website: data.website?.trim() || ""
      });

      // Update or create public profile
      const existingProfiles = await base44.entities.UserPublicProfile.filter({ userId: currentUser.id });
      if (existingProfiles.length > 0) {
        // Enforce one-time name change limit (server-side guard against race conditions)
        const nameIsChanging = data.full_name.trim() !== (existingProfiles[0].fullName || "");
        if (nameIsChanging && existingProfiles[0].nameChangedAt) {
          throw new Error(t('nameChangeLocked'));
        }
        await base44.entities.UserPublicProfile.update(existingProfiles[0].id, {
          fullName: data.full_name.trim(),
          email: currentUser.email,
          nameChangedAt: nameIsChanging ? new Date().toISOString() : (existingProfiles[0].nameChangedAt || undefined),
          bio: data.bio?.trim() || "",
          linkedin: data.linkedin?.trim() || "",
          twitter: data.twitter?.trim() || "",
          facebook: data.facebook?.trim() || "",
          instagram: data.instagram?.trim() || "",
          website: data.website?.trim() || ""
        });
      } else {
        await base44.entities.UserPublicProfile.create({
          userId: currentUser.id,
          email: currentUser.email,
          fullName: data.full_name.trim(),
          bio: data.bio?.trim() || "",
          linkedin: data.linkedin?.trim() || "",
          twitter: data.twitter?.trim() || "",
          facebook: data.facebook?.trim() || "",
          instagram: data.instagram?.trim() || "",
          website: data.website?.trim() || ""
        });
      }

      return data;
    },
    onSuccess: async (data) => {
      // Invalidate all relevant user data queries to force refetch
      await queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      await queryClient.invalidateQueries({ queryKey: ['viewUser'] });
      await queryClient.invalidateQueries({ queryKey: ['viewUserProfile'] });
      await queryClient.invalidateQueries({ queryKey: ['publicProfiles'] });
      await queryClient.invalidateQueries({ queryKey: ['ownPublicProfile'] });
      // Invalidate per-user profile query + in-memory cache so suggestions,
      // comments, and other components using useUserProfile see the new name.
      if (currentUser?.id) {
        await queryClient.invalidateQueries({ queryKey: ['userProfile', currentUser.id] });
        userProfileCache.invalidate(currentUser.id);
      }
      if (currentUser?.email) {
        userProfileCache.invalidateByEmail(currentUser.email);
      }
      // Invalidate all document aggregated-data caches so suggestion cards and
      // comments (which resolve names from aggregatedData.publicProfiles) refetch
      // with the updated fullName on the next document visit.
      await queryClient.invalidateQueries({ queryKey: ['documentAggregatedData'] });
      // Invalidate targeted commenter-profile caches (CommentsSection) so comment
      // threads refetch with the updated fullName.
      await queryClient.invalidateQueries({ queryKey: ['commenterProfiles'] });

      setSuccess(t('profileUpdatedSuccess'));
      setIsEditing(false);
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (err) => {
      setError(err.message || t('profileUpdateFailed'));
      setTimeout(() => setError(null), 5000);
    }
  });

  const handleSave = (e) => {
    if (e) e.preventDefault();
    setError(null);

    // If the user is changing their name for the first time, show a warning dialog.
    const nameChanged = formData.full_name.trim() !== (user?.full_name || "").trim();
    if (nameChanged && !hasChangedName) {
      setShowNameChangeWarning(true);
      return;
    }

    updateProfileMutation.mutate(formData);
  };

  const confirmNameChange = () => {
    setShowNameChangeWarning(false);
    updateProfileMutation.mutate(formData);
  };

  const handleCancel = () => {
    setFormData({
      full_name: user?.full_name || "",
      bio: user?.bio || "",
      linkedin: user?.linkedin || "",
      twitter: user?.twitter || "",
      facebook: user?.facebook || "",
      instagram: user?.instagram || "",
      website: user?.website || ""
    });
    setIsEditing(false);
    setError(null);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-2 md:p-6">
        <div className="max-w-4xl mx-auto space-y-3 md:space-y-6 px-2 md:px-4">
          <Skeleton className="h-10 md:h-12 w-32 md:w-48" />
          <Skeleton className="h-48 md:h-64 w-full" />
        </div>
      </div>);

  }

  if (!user) {
    if (!viewUserId) {
      base44.auth.redirectToLogin(window.location.pathname);
    }
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-2 md:p-6 w-full max-w-full overflow-x-hidden">
      <div className="max-w-4xl mx-auto space-y-3 md:space-y-6 px-2 md:px-0 w-full max-w-full">
        <PageHeader
          title={t('profile')}
          backUrl={createPageUrl("Home")} />
        

        {error &&
        <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        }

        {success &&
        <Alert className="bg-green-50 border-green-200">
            <CheckCircle className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-800">{success}</AlertDescription>
          </Alert>
        }



        <AlertDialog open={showNameChangeWarning} onOpenChange={setShowNameChangeWarning}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0" />
                {t('nameChangeWarningTitle')}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t('nameChangeWarningMessage')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmNameChange}
                className="bg-amber-600 hover:bg-amber-700 text-white">
                {t('nameChangeConfirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <ProfileBadges userId={user.id} userName={user.full_name} isOwnProfile={isOwnProfile} />

        <Card className="bg-white overflow-hidden w-full max-w-full">
          <CardHeader className="p-3 md:p-6">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-2 md:gap-3">
              <div className="min-w-0">
                <CardTitle className="break-words">{t('personalInformation')}</CardTitle>
                <CardDescription className="break-words">{isOwnProfile ? t('yourAccountDetails') : t('userProfile', { name: user.full_name })}</CardDescription>
              </div>
              {!isEditing && isOwnProfile ?
              <Button onClick={() => setIsEditing(true)} variant="outline" size="sm" className="shrink-0">
                  <Edit2 className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {t('editProfile')}
                </Button> :
              isOwnProfile ?
              <div className="flex gap-2 shrink-0">
                  <Button onClick={handleCancel} variant="outline" size="sm">
                    <X className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                    {t('cancel')}
                  </Button>
                  <Button
                  onClick={handleSave}
                  disabled={updateProfileMutation.isPending}
                  size="sm"
                  className="bg-gradient-to-r from-blue-600 to-indigo-600">
                  
                    <Save className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                    {updateProfileMutation.isPending ? t('saving') : t('saveChanges')}
                  </Button>
                </div> :
              <Button
                asChild
                size="sm"
                className="shrink-0 bg-gradient-to-r from-blue-600 to-indigo-600">
                <Link to={`/Messages?newRecipient=${user.id}`}>
                  <MessageSquare className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {language === 'he' ? 'שלח הודעה' : language === 'ar' ? 'إرسال رسالة' : 'Send Message'}
                </Link>
              </Button>}
            </div>
          </CardHeader>
          <CardContent className="space-y-3 md:space-y-6 p-3 md:p-6 w-full max-w-full">
            <div className="space-y-3 md:space-y-4 w-full max-w-full">
              <div className="flex items-start gap-2 md:gap-4">
                <div className="w-12 h-12 md:w-20 md:h-20 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-full flex items-center justify-center text-white text-xl md:text-3xl font-bold shadow-lg flex-shrink-0">
                  {user.full_name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="flex-1 space-y-3 md:space-y-4 min-w-0 max-w-full overflow-hidden">
                  <div>
                    <Label htmlFor="full_name" className="flex items-center gap-2">
                      <User className="w-4 h-4" />
                      {t('displayName')}
                    </Label>
                    {isEditing ?
                    <>
                      <Input
                        id="full_name"
                        value={formData.full_name}
                        onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                        placeholder={t('enterDisplayName')}
                        disabled={hasChangedName}
                        className="mt-1" />
                      {hasChangedName &&
                        <p className="text-xs text-amber-600 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 flex-shrink-0" />
                          {t('nameChangeLocked')}
                        </p>
                      }
                    </> :


                    <p className="text-base md:text-lg font-medium text-slate-900 mt-1 break-words">{user.full_name}</p>
                    }
                  </div>

                  {isOwnProfile &&
                  <div>
                      <Label className="flex items-center gap-2">
                        <Mail className="w-4 h-4" />
                        {t('email')}
                      </Label>
                      <p className="text-slate-700 mt-1 break-all text-sm md:text-base">{user.email}</p>
                      <p className="text-xs text-slate-500 mt-1">{t('emailCannotBeChanged')}</p>
                    </div>
                  }

                  <div>
                    <Label className="flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      {t('role')}
                    </Label>
                    <div className="mt-1">
                      <Badge variant="outline" className={
                      user.role === 'admin' ?
                      'bg-purple-100 text-purple-800 border-purple-200' :
                      'bg-blue-100 text-blue-800 border-blue-200'
                      }>
                        {user.role || 'user'}
                      </Badge>
                    </div>
                  </div>

                  {isOwnProfile &&
                  <div className="space-y-3">
                      <div>
                        <Label className="flex items-center gap-2">
                          <Bell className="w-4 h-4" />
                          {language === 'he' ? 'שפת התראות' : language === 'ar' ? 'لغة الإشعارات' : 'Notification Language'}
                        </Label>
                        <p className="text-xs text-slate-500 mt-1">
                          {language === 'he' ?
                        `ההתראות יישלחו ב: ${user?.preferredLanguage === 'en' ? 'English' : user?.preferredLanguage === 'ar' ? 'العربية' : 'עברית'} (לפי הגדרת השפה שלך במערכת)` :
                        language === 'ar' ?
                        `سيتم إرسال الإشعارات بـ: ${user?.preferredLanguage === 'en' ? 'English' : user?.preferredLanguage === 'ar' ? 'العربية' : 'עברית'} (حسب إعداد اللغة في النظام)` :
                        `Notifications will be sent in: ${user?.preferredLanguage === 'en' ? 'English' : user?.preferredLanguage === 'ar' ? 'العربية' : 'עברית'} (based on your app language setting)`}
                        </p>
                      </div>
                      <div>
                        


                      
                        <Link to={createPageUrl("EmailSettings")}>
                          


                        
                        </Link>
                      </div>
                    </div>
                  }
                </div>
              </div>

              <div className="border-t pt-4 space-y-4">
                  {(user.bio || isOwnProfile && currentUser) &&
                <div>
                    <Label htmlFor="bio" className="text-sm font-medium text-slate-700">
                      {language === 'he' ? 'ביו' : language === 'ar' ? 'نبذة' : 'Bio'}
                    </Label>
                    {isEditing ?
                  <textarea
                    id="bio"
                    value={formData.bio}
                    onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                    placeholder={language === 'he' ? 'ספר/י קצת על עצמך...' : language === 'ar' ? 'أخبرنا قليلاً عن نفسك...' : 'Tell us a little about yourself...'}
                    className="w-full mt-1 p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-h-[100px] resize-y"
                    dir={isRTL ? 'rtl' : 'ltr'} /> :


                  <p className="text-slate-700 mt-1 whitespace-pre-wrap" dir={isRTL ? 'rtl' : 'ltr'}>
                      {user.bio || <span className="text-slate-400 italic">{language === 'he' ? 'לא הוזן ביו' : language === 'ar' ? 'لم تتم إضافة نبذة' : 'No bio added'}</span>}
                    </p>
                  }
                    </div>
                }

                {(user.linkedin || user.twitter || user.facebook || user.instagram || user.website || isOwnProfile && currentUser) &&
                <div>
                    <Label className="text-sm font-medium text-slate-700 mb-2 block">
                      {language === 'he' ? 'רשתות חברתיות וקישורים' : language === 'ar' ? 'الشبكات الاجتماعية والروابط' : 'Social Networks & Links'}
                    </Label>
                    <div className="space-y-2 md:space-y-3">
                      {(user.linkedin || isEditing) &&
                    <div className="flex items-center gap-2 min-w-0">
                          <Linkedin className="w-4 h-4 md:w-5 md:h-5 text-blue-600 shrink-0" />
                          {isEditing ?
                      <Input
                        value={formData.linkedin}
                        onChange={(e) => setFormData({ ...formData, linkedin: e.target.value })}
                        placeholder="https://linkedin.com/in/username"
                        className="flex-1 min-w-0 text-sm" /> :

                      user.linkedin ?
                      <a
                        href={user.linkedin.startsWith('http') ? user.linkedin : `https://${user.linkedin}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline text-xs md:text-sm flex-1 truncate min-w-0">
                        
                              {user.linkedin}
                            </a> :

                      <span className="text-slate-400 text-xs md:text-sm italic">{language === 'he' ? 'לא הוזן' : language === 'ar' ? 'لم يُضف' : 'Not added'}</span>
                      }
                        </div>
                    }

                      {(user.twitter || isEditing) &&
                    <div className="flex items-center gap-2 min-w-0">
                          <Twitter className="w-4 h-4 md:w-5 md:h-5 text-sky-500 shrink-0" />
                          {isEditing ?
                      <Input
                        value={formData.twitter}
                        onChange={(e) => setFormData({ ...formData, twitter: e.target.value })}
                        placeholder="https://twitter.com/username"
                        className="flex-1 min-w-0 text-sm" /> :

                      user.twitter ?
                      <a
                        href={user.twitter.startsWith('http') ? user.twitter : `https://${user.twitter}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline text-xs md:text-sm flex-1 truncate min-w-0">
                        
                              {user.twitter}
                            </a> :

                      <span className="text-slate-400 text-xs md:text-sm italic">{language === 'he' ? 'לא הוזן' : language === 'ar' ? 'لم يُضف' : 'Not added'}</span>
                      }
                        </div>
                    }

                      {(user.facebook || isEditing) &&
                    <div className="flex items-center gap-2 min-w-0">
                          <Facebook className="w-4 h-4 md:w-5 md:h-5 text-blue-700 shrink-0" />
                          {isEditing ?
                      <Input
                        value={formData.facebook}
                        onChange={(e) => setFormData({ ...formData, facebook: e.target.value })}
                        placeholder="https://facebook.com/username"
                        className="flex-1 min-w-0 text-sm" /> :

                      user.facebook ?
                      <a
                        href={user.facebook.startsWith('http') ? user.facebook : `https://${user.facebook}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline text-xs md:text-sm flex-1 truncate min-w-0">
                        
                              {user.facebook}
                            </a> :

                      <span className="text-slate-400 text-xs md:text-sm italic">{language === 'he' ? 'לא הוזן' : language === 'ar' ? 'لم يُضف' : 'Not added'}</span>
                      }
                        </div>
                    }

                      {(user.instagram || isEditing) &&
                    <div className="flex items-center gap-2 min-w-0">
                          <Instagram className="w-4 h-4 md:w-5 md:h-5 text-pink-600 shrink-0" />
                          {isEditing ?
                      <Input
                        value={formData.instagram}
                        onChange={(e) => setFormData({ ...formData, instagram: e.target.value })}
                        placeholder="https://instagram.com/username"
                        className="flex-1 min-w-0 text-sm" /> :

                      user.instagram ?
                      <a
                        href={user.instagram.startsWith('http') ? user.instagram : `https://${user.instagram}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline text-xs md:text-sm flex-1 truncate min-w-0">
                        
                              {user.instagram}
                            </a> :

                      <span className="text-slate-400 text-xs md:text-sm italic">{language === 'he' ? 'לא הוזן' : language === 'ar' ? 'لم يُضف' : 'Not added'}</span>
                      }
                        </div>
                    }

                      {(user.website || isEditing) &&
                    <div className="flex items-center gap-2 min-w-0">
                          <Globe className="w-4 h-4 md:w-5 md:h-5 text-slate-600 shrink-0" />
                          {isEditing ?
                      <Input
                        value={formData.website}
                        onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                        placeholder="https://yourwebsite.com"
                        className="flex-1 min-w-0 text-sm" /> :

                      user.website ?
                      <a
                        href={user.website.startsWith('http') ? user.website : `https://${user.website}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline text-xs md:text-sm flex-1 truncate min-w-0">
                        
                              {user.website}
                            </a> :

                      <span className="text-slate-400 text-xs md:text-sm italic">{language === 'he' ? 'לא הוזן' : language === 'ar' ? 'لم يُضف' : 'Not added'}</span>
                      }
                        </div>
                    }
                    </div>
                  </div>
                }
              </div>
            </div>

            {isOwnProfile && <EmailPreferences user={user} />}

            <div className="border-t pt-4">
              <p className="text-xs text-slate-500">
                {language === 'he' ? 'חבר מאז' : language === 'ar' ? 'عضو منذ' : 'Member since'} {formatLocalDate(user.created_date, 'DD/MM/YYYY')}
              </p>
            </div>
          </CardContent>
        </Card>

        {!isOwnProfile && currentUser && user?.id &&
        <PointsTransferCard
          recipient={{ id: user.id, name: user.full_name }}
          currentUser={currentUser} />

        }

        <Card id="activity" className="bg-white overflow-hidden w-full max-w-full scroll-mt-24">
          <CardHeader className="p-3 md:p-6">
            <CardTitle className="break-words">{t('activitySummary')}</CardTitle>
            <CardDescription className="break-words">
              {isOwnProfile ? t('contributionDescription') : t('activityOf', { name: user.full_name })}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-3 md:p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className="flex items-center gap-3 p-4 bg-blue-50 rounded-lg cursor-pointer hover:bg-blue-100 transition-colors"
                onClick={() => setShowPointsHistory(!showPointsHistory)}>
                
                <Sparkles className="w-6 h-6 text-blue-600" />
                <div>
                  <p className="text-sm text-slate-500">{t('points')}</p>
                  <p className="text-xl font-bold text-slate-900">{user.points || 1000}</p>
                </div>
              </div>
              <div
                className="flex items-center gap-3 p-4 bg-green-50 rounded-lg cursor-pointer hover:bg-green-100 transition-colors"
                onClick={() => setActiveTab('accepted')}>
                
                <CheckCircle className="w-6 h-6 text-green-600" />
                <div>
                  <p className="text-sm text-slate-500">
                    {isOwnProfile ? t('acceptedSuggestions') : t('acceptedSuggestionsOf', { name: user.full_name })}
                  </p>
                  <p className="text-xl font-bold text-slate-900">{acceptedSuggestions.length}</p>
                </div>
              </div>
            </div>

            {showPointsHistory &&
            <div className="border-t pt-4">
                <h3 className="text-lg font-semibold text-slate-900 mb-3">
                  {language === 'he' ? 'היסטוריית נקודות' : language === 'ar' ? 'تاريخ النقاط' : 'Points History'}
                </h3>
                <PointsHistoryList transactions={pointsTransactions} truncated={pointsTransactions.length >= 200} />
              </div>
            }

            <ProfileActivityTabs
              userSuggestions={userSuggestions}
              userComments={userComments}
              acceptedSuggestions={acceptedSuggestions}
              isLoading={isLoadingActivity}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
            />
          </CardContent>
        </Card>

        {isOwnProfile && <DeleteAccountCard />}

      </div>
    </div>);

}