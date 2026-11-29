import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FileText, Plus, Trash2, AlertCircle, Upload, Loader2, CheckCircle, Merge, Split } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/components/LanguageContext";
import PageHeader from "../components/PageHeader";
import DocumentDescriptionEditor from '@/components/document/DocumentDescriptionEditor';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import ExtractionCompletenessNotice from '@/components/document/ExtractionCompletenessNotice';


const detectLanguage = (text) => {
  const hebrewPattern = /[\u0590-\u05FF]/;
  const arabicPattern = /[\u0600-\u06FF]/;
  
  if (hebrewPattern.test(text)) return 'he';
  if (arabicPattern.test(text)) return 'ar';
  return 'en';
};

export default function CreateDocument() {
  const { t, isRTL, language } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const groupId = searchParams.get('groupId');
  const queryClient = useQueryClient();
  const [error, setError] = useState(null);
  const [creationMode, setCreationMode] = useState("manual");


  const { data: user, isLoading: userLoading } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  // Only the URL names already taken, not every document record: this page
  // needs a uniqueness check, while documents carry long rich-text descriptions.
  const { data: takenUrlNames = [] } = useQuery({
    queryKey: ['documentUrlNames'],
    queryFn: async () => {
      const res = await base44.entities.Document.list({ distinct: 'urlName' });
      return Array.isArray(res) ? res : (res?.items || []);
    },
    staleTime: 5 * 60 * 1000,
  });

  // Check if user is group admin for the target group
  const { data: isGroupAdmin } = useQuery({
    queryKey: ['isGroupAdmin', groupId, user?.id],
    queryFn: async () => {
      if (!groupId || !user?.id) return false;
      const members = await base44.entities.GroupMember.filter({ groupId, userId: user.id });
      return members.length > 0 && members[0].role === 'admin';
    },
    enabled: !!groupId && !!user?.id,
    initialData: false,
  });

  const { data: groupData } = useQuery({
    queryKey: ['group', groupId],
    queryFn: () => base44.entities.Group.filter({ id: groupId }).then(r => r[0]),
    enabled: !!groupId,
  });

  const [formData, setFormData] = useState({
    title: "",
    urlName: "",
    description: "",
    votingButtonsEnabled: true,
    gamificationEnabled: false,
    defaultSuggestionLifetimeHours: 72,
    groupId: groupId || null,
  });

  const [topics, setTopics] = useState([{ title: "", sections: [{ content: "" }] }]);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [extractedStructure, setExtractedStructure] = useState(null);
  const [processingStage, setProcessingStage] = useState("");
  const [completeness, setCompleteness] = useState(null);
  // Only a detected omission blocks creation. An inconclusive check is shown as
  // a warning so the user can review what was extracted instead of losing it.
  const importBlocked = isProcessing || completeness?.status === 'missing';
  const completenessBlockedMessage = language === 'he' ? 'זוהה תוכן חסר בחילוץ. הוסף את החסר ידנית או העלה את הקובץ מחדש.' : language === 'ar' ? 'اكتُشف محتوى مفقود. أضف الناقص يدويًا أو أعد رفع الملف.' : 'Missing content was detected. Add what is missing manually or upload the file again.';

  useEffect(() => {
    if (!userLoading && !user) {
      base44.auth.redirectToLogin(window.location.pathname);
    }
  }, [user, userLoading]);

  // Update formData when groupId from URL changes
  useEffect(() => {
    if (groupId) {
      setFormData(prev => ({
        ...prev,
        groupId: groupId
      }));
    }
  }, [groupId]);



  const validateUrlName = (urlName) => {
    if (!urlName || urlName.trim() === "") {
      return "URL name is required";
    }
    if (!/^[a-z0-9-]+$/.test(urlName)) {
      return "URL name can only contain lowercase letters, numbers, and hyphens";
    }
    const exists = takenUrlNames.includes(urlName);
    if (exists) {
      return "This URL name is already taken. Please choose another.";
    }
    return null;
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const validTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (!validTypes.includes(file.type)) {
      setError("Please upload a PDF or Word document (.pdf, .doc, .docx)");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("File size must be less than 10MB");
      return;
    }

    setUploadedFile(file);
    setExtractedStructure(null);
    setCompleteness({ status: 'checking' });
    setError(null);
    setIsProcessing(true);
    setProcessingStage("מעלה קובץ...");

    let importFileId = null;
    try {
      console.log("[PDF Upload] Starting file upload...", file.name, file.size);
      const startTime = Date.now();
      
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      console.log("[PDF Upload] File uploaded in", Date.now() - startTime, "ms");

      // Register the upload as a record this user owns. The extraction function
      // resolves the private file only through that record, so knowing another
      // user's file address is never enough to have it read.
      const importFile = await base44.entities.ImportFile.create({
        userId: user.id,
        fileUri: file_uri,
        fileName: file.name,
      });
      importFileId = importFile.id;
      
      setProcessingStage(language === 'he' ? 'מחלץ תוכן ובודק שלמות מול הקובץ המקורי...' : language === 'ar' ? 'جارٍ استخراج المحتوى والتحقق من اكتماله مقابل الملف الأصلي...' : 'Extracting content and checking completeness against the original file...');
      console.log("[PDF Upload] Starting LLM analysis...");
      const llmStartTime = Date.now();

      const response = await base44.functions.invoke('extractDocumentStructure', { importFileId });
      const result = response.data;
      const report = result?.completeness || { status: 'uncertain' };
      setCompleteness(report);
       
      console.log("[PDF Upload] LLM completed in", Date.now() - llmStartTime, "ms");
      console.log("[PDF Upload] Result:", JSON.stringify(result).substring(0, 500));

      setProcessingStage("מאמת נתונים...");

      if (!result || !result.topics || !Array.isArray(result.topics)) {
        console.error("[PDF Upload] Invalid result:", result);
        throw new Error("לא הצלחנו לחלץ מבנה תקין מהמסמך");
      }
      
      console.log("[PDF Upload] Found", result.topics.length, "raw topics");

      const validTopics = result.topics.filter(topic => {
        const isValid = topic.title &&
               topic.sections &&
               Array.isArray(topic.sections) &&
               topic.sections.length > 0 &&
               topic.sections.some(section => section.content && section.content.trim().length > 0);
        if (!isValid) {
          console.log("[PDF Upload] Filtered out invalid topic:", topic.title);
        }
        return isValid;
      });

      if (validTopics.length === 0 && !result.description?.trim()) {
        console.error("[PDF Upload] No valid topics after filtering");
        throw new Error("לא נמצאו נושאים תקינים במסמך. נסה יצירה ידנית.");
      }

      const cleanTopics = validTopics.map(topic => ({
        title: topic.title.trim(),
        sections: topic.sections
          .filter(section => section.content && section.content.trim().length > 0)
          .map(section => ({
            content: section.content.trim()
          }))
      }));

      const totalSections = cleanTopics.reduce((sum, t) => sum + t.sections.length, 0);
      console.log("[PDF Upload] Final structure:", cleanTopics.length, "topics,", totalSections, "sections");

      setExtractedStructure({ ...result, topics: cleanTopics });

      const suggestedTitle = result.title?.trim() || file.name.replace(/\.[^/.]+$/, "");
      const suggestedUrlName = suggestedTitle
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .substring(0, 50);

      setFormData(prev => ({
        ...prev,
        title: suggestedTitle,
        urlName: suggestedUrlName,
        description: sanitizeHtml(result.description || ''),
      }));

      setTopics(cleanTopics.length ? cleanTopics : [{ title: '', sections: [{ content: '' }] }]);
      setProcessingStage("הושלם!");

    } catch (err) {
      console.error("[PDF Upload] ERROR:", err);
      console.error("[PDF Upload] Error stack:", err.stack);
      setCompleteness({ status: 'uncertain' });
      setError(err.response?.data?.error || err.message || "שגיאה בעיבוד המסמך. נסה יצירה ידנית או קובץ אחר.");
      setUploadedFile(null);
      setExtractedStructure(null);
    } finally {
      // The upload record only carries the file address through this extraction.
      if (importFileId) base44.entities.ImportFile.delete(importFileId).catch(() => {});
      console.log("[PDF Upload] Process finished");
      setIsProcessing(false);
      setTimeout(() => setProcessingStage(""), 2000);
    }
  };

  const createDocMutation = useMutation({
    mutationFn: async (data) => {
      if (importBlocked) throw new Error(completenessBlockedMessage);
      const urlError = validateUrlName(data.urlName);
      if (urlError) {
        throw new Error(urlError);
      }

      const validTopics = data.topics.filter(t =>
        t.title && t.title.trim() &&
        t.sections && t.sections.length > 0 &&
        t.sections.some(s => s.content && s.content.trim())
      );

      if (validTopics.length === 0) {
        throw new Error("Please add at least one topic with one section");
      }

      // Check if user exists and is admin - admins don't pay for document creation
      if (!user || !user.id) {
        throw new Error('User not authenticated');
      }
      
      // NOTE: Public profile already ensured by Layout on mount - no need to check here

      const doc = await base44.entities.Document.create({
        title: data.title.trim(),
        urlName: data.urlName.trim(),
        description: sanitizeHtml(data.description || ''),
        votingButtonsEnabled: data.votingButtonsEnabled,
        gamificationEnabled: data.gamificationEnabled,
        defaultSuggestionLifetimeHours: data.defaultSuggestionLifetimeHours,
        avgSuggestionConsensus: 0.5,
        totalUsersInteracted: 0,
        threshold: 0,
        originalLanguage: language,
        groupId: data.groupId || null,
      });

      await base44.entities.DocumentAdmin.create({
        documentId: doc.id,
        userId: user.id,
      });

      for (let i = 0; i < validTopics.length; i++) {
        const topicData = validTopics[i];

        const topicTitle = topicData.title.trim();
        const topicLanguage = detectLanguage(topicTitle);
        
        const topic = await base44.entities.Topic.create({
          documentId: doc.id,
          title: topicTitle,
          order: i,
          originalLanguage: topicLanguage,
        });

        const validSections = topicData.sections.filter(s => s.content && s.content.trim());

        for (let j = 0; j < validSections.length; j++) {
          const sectionContent = validSections[j].content.trim();
          const sectionLanguage = detectLanguage(sectionContent);

          const newSection = await base44.entities.Section.create({
            documentId: doc.id,
            topicId: topic.id,
            content: sectionContent,
            order: j,
            lastEditedBy: user.id,
            originalLanguage: sectionLanguage,
          });

          // שמירת גרסה ראשונית של הסעיף
          await base44.entities.DocumentVersion.create({
            documentId: doc.id,
            sectionId: newSection.id,
            content: sectionContent,
            changeDescription: 'גרסה ראשונית',
            version: 0,
            changeType: 'section_created',
          });
        }
      }

      return doc;
    },
    onSuccess: async (doc) => {
      console.log('[CREATE DOC] Document created:', doc.id);
      
      // Pre-cache the document in React Query
      queryClient.setQueryData(['document', doc.id], doc);
      
      // Invalidate queries and wait for them to settle
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['publicDocuments'] }),
        queryClient.invalidateQueries({ queryKey: ['documentUrlNames'] }),
        queryClient.invalidateQueries({ queryKey: ['currentUser'] })
      ]);
      
      console.log('[CREATE DOC] Queries invalidated, navigating to document');
      
      // Small delay to ensure all data is ready before navigation
      setTimeout(() => {
        navigate(`${createPageUrl("DocumentView")}?id=${doc.id}`);
      }, 300);
    },
    onError: (err) => {
      console.error("Document creation error:", err);
      setError(err.message || "Failed to create document. Please try again.");
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setError(null);
    if (importBlocked) {
      setError(completenessBlockedMessage);
      return;
    }

    if (!formData.title || !formData.title.trim()) {
      setError("Document title is required");
      return;
    }

    if (formData.title.trim().length < 3) {
      setError("Title must be at least 3 characters long");
      return;
    }

    const urlError = validateUrlName(formData.urlName);
    if (urlError) {
      setError(urlError);
      return;
    }

    const validTopics = topics.filter(t =>
      t.title && t.title.trim() &&
      t.sections && t.sections.length > 0 &&
      t.sections.some(s => s.content && s.content.trim())
    );

    if (validTopics.length === 0) {
      setError("Please add at least one topic with one section containing content");
      return;
    }

    createDocMutation.mutate({ ...formData, topics: validTopics });
  };

  const addTopic = () => {
    setTopics([...topics, { title: "", sections: [{ content: "" }] }]);
  };

  const removeTopic = (index) => {
    if (topics.length === 1) {
      setError("Document must have at least one topic");
      return;
    }
    setTopics(topics.filter((_, i) => i !== index));
  };

  const addSection = (topicIndex) => {
    const newTopics = [...topics];
    newTopics[topicIndex].sections.push({ content: "" });
    setTopics(newTopics);
  };

  const removeSection = (topicIndex, sectionIndex) => {
    const newTopics = [...topics];
    if (newTopics[topicIndex].sections.length === 1) {
      setError("Each topic must have at least one section");
      return;
    }
    newTopics[topicIndex].sections = newTopics[topicIndex].sections.filter((_, i) => i !== sectionIndex);
    setTopics(newTopics);
  };

  const mergeSections = (topicIndex, sectionIndex) => {
    if (sectionIndex === 0) return; // Can't merge with previous if first
    const newTopics = [...topics];
    const currentSection = newTopics[topicIndex].sections[sectionIndex];
    const previousSection = newTopics[topicIndex].sections[sectionIndex - 1];
    
    // Merge current into previous
    newTopics[topicIndex].sections[sectionIndex - 1].content = 
      previousSection.content + '\n\n' + currentSection.content;
    
    // Remove current section
    newTopics[topicIndex].sections.splice(sectionIndex, 1);
    setTopics(newTopics);
  };

  const splitSection = (topicIndex, sectionIndex) => {
    const newTopics = [...topics];
    const section = newTopics[topicIndex].sections[sectionIndex];
    const content = section.content.trim();
    
    if (!content) return;
    
    // Find midpoint (by newlines or half of content)
    const lines = content.split('\n');
    const midpoint = Math.ceil(lines.length / 2);
    
    const firstHalf = lines.slice(0, midpoint).join('\n');
    const secondHalf = lines.slice(midpoint).join('\n');
    
    // Update current section with first half
    newTopics[topicIndex].sections[sectionIndex].content = firstHalf;
    
    // Insert new section with second half
    newTopics[topicIndex].sections.splice(sectionIndex + 1, 0, { content: secondHalf });
    setTopics(newTopics);
  };

  const resetUpload = () => {
    setCompleteness(null);
    setError(null);
    setUploadedFile(null);
    setExtractedStructure(null);
    setTopics([{ title: "", sections: [{ content: "" }] }]);
    setFormData({
      ...formData,
      title: "",
      urlName: "",
      description: "",
    });
  };

  if (userLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <PageHeader title={t('createNewDocument')} />

        <p className={`text-slate-600 ${isRTL ? 'text-right' : ''}`}>{t('fillDetailsBelow')}</p>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!isProcessing && <ExtractionCompletenessNotice report={completeness} language={language} onReset={resetUpload} />}

        <Tabs value={creationMode} onValueChange={(val) => {
          setCreationMode(val);
          setError(null);
        }} className="mb-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="manual">
              <FileText className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
              {t('cdManualCreation')}
            </TabsTrigger>
            <TabsTrigger value="upload">
              <Upload className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
              {t('cdUploadDocument')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="mt-6">
            <Card className="border-2 border-dashed border-slate-300 bg-white">
              <CardHeader dir={isRTL ? 'rtl' : 'ltr'} className={isRTL ? 'text-right' : 'text-left'}>
                <CardTitle>{t('cdUploadSyncTitle')}</CardTitle>
                <CardDescription>{t('cdUploadSyncDesc')}</CardDescription>
              </CardHeader>
              <CardContent>
                {!uploadedFile && !isProcessing && (
                  <div className="text-center py-12">
                    <div className="w-20 h-20 mx-auto mb-4 bg-blue-100 rounded-full flex items-center justify-center">
                      <Upload className="w-10 h-10 text-blue-600" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">{t('cdUploadYourDoc')}</h3>
                    <p className="text-sm text-slate-600 mb-4">{t('cdUploadAnalyze')}</p>
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <Button type="button" asChild className="bg-gradient-to-r from-blue-600 to-indigo-600">
                        <span>
                          <Upload className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                          {t('cdChooseFile')}
                        </span>
                      </Button>
                      <input
                        id="file-upload"
                        type="file"
                        accept=".pdf,.doc,.docx"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-xs text-slate-500 mt-4">{t('cdSupportedFormats')}</p>
                  </div>
                )}

                {isProcessing && (
                  <div className="text-center py-12">
                    <Loader2 className="w-16 h-16 mx-auto mb-4 text-blue-600 animate-spin" />
                    <h3 className="text-lg font-semibold text-slate-900 mb-2">{t('cdProcessingDoc')}</h3>
                    <p className="text-slate-600">{processingStage}</p>
                    <p className="text-sm text-slate-400 mt-2">{t('cdProcessingTime')}</p>
                    <div className="mt-4 max-w-md mx-auto">
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 h-2 rounded-full animate-pulse" style={{ width: '60%' }} />
                      </div>
                    </div>
                  </div>
                )}

                {uploadedFile && !isProcessing && extractedStructure && (
                  <div className="space-y-4">
                    <Alert className="bg-green-50 border-green-200">
                      <CheckCircle className="h-4 w-4 text-green-600" />
                      <AlertDescription className="text-green-800">
                        {t('cdSuccessFound', {
                          topics: extractedStructure.topics.length,
                          sections: extractedStructure.topics.reduce((sum, tp) => sum + tp.sections.length, 0)
                        })}
                      </AlertDescription>
                    </Alert>
                    <div className={`flex items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                          <FileText className="w-6 h-6 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{uploadedFile.name}</p>
                          <p className="text-sm text-slate-500">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                        </div>
                      </div>
                      <Button variant="outline" onClick={resetUpload} size="sm">
                        {t('cdUploadDifferentFile')}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {(creationMode === "manual" || extractedStructure) && (
          <form onSubmit={handleSubmit} className="space-y-6">
            <Card className="bg-white">
              <CardHeader>
                <CardTitle>{t('cdDocumentDetails')}</CardTitle>
                <CardDescription>{t('cdDocumentDetailsDesc')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="title">{t('cdDocumentTitle')} *</Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder={language === 'he' ? 'למשל: חוקת הקהילה' : language === 'ar' ? 'مثال: دستور المجتمع' : 'e.g., Community Constitution'}
                    required
                    dir={isRTL ? 'rtl' : 'ltr'}
                  />
                </div>

                <div>
                  <DocumentDescriptionEditor
                    value={formData.description}
                    onChange={(description) => setFormData(prev => ({ ...prev, description }))}
                    language={language}
                  />
                </div>

                <div>
                  <Label htmlFor="urlName">{t('cdUrlName')} *</Label>
                  <Input
                    id="urlName"
                    value={formData.urlName}
                    onChange={(e) => {
                      const cleaned = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-');
                      setFormData({ ...formData, urlName: cleaned });
                    }}
                    placeholder="e.g., community-constitution"
                    required
                    dir="ltr"
                  />
                  <p className="text-xs text-slate-500 mt-1">{t('cdUrlNameHint')}</p>
                  {formData.urlName && validateUrlName(formData.urlName) && (
                    <p className="text-xs text-red-600 mt-1">{validateUrlName(formData.urlName)}</p>
                  )}
                </div>

                <div className={`flex items-center justify-between p-4 bg-slate-50 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <div className={isRTL ? 'text-right' : ''}>
                    <Label htmlFor="voting" className="text-base">{t('cdEnableVoting')}</Label>
                    <p className="text-sm text-slate-500">{t('cdEnableVotingDesc')}</p>
                  </div>
                  <Switch
                    id="voting"
                    checked={formData.votingButtonsEnabled}
                    onCheckedChange={(checked) => setFormData({ ...formData, votingButtonsEnabled: checked })}
                  />
                </div>

                <div className={`flex items-center justify-between p-4 bg-blue-50 rounded-lg border border-blue-200 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <div className={isRTL ? 'text-right' : ''}>
                    <Label htmlFor="gamification" className="text-base">{t('cdEnableGamification')}</Label>
                    <p className="text-sm text-slate-500">{t('cdEnableGamificationDesc')}</p>
                  </div>
                  <Switch
                    id="gamification"
                    checked={formData.gamificationEnabled}
                    onCheckedChange={(checked) => setFormData({ ...formData, gamificationEnabled: checked })}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white">
              <CardHeader>
                <CardTitle>{t('cdTopicsSections')}</CardTitle>
                <CardDescription>
                  {extractedStructure ? t('cdTopicsSectionsExtracted') : t('cdTopicsSectionsDesc')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {topics.map((topic, topicIndex) => (
                  <div key={topicIndex} className="border-2 border-slate-200 rounded-lg p-4 space-y-4 bg-slate-50">
                    <div className={`flex gap-2 items-start ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className="flex-1">
                        <Label className="text-xs text-slate-500 mb-1">{t('cdTopicLabel', { num: topicIndex + 1 })}</Label>
                        <Input
                          value={topic.title}
                          onChange={(e) => {
                            const newTopics = [...topics];
                            newTopics[topicIndex].title = e.target.value;
                            setTopics(newTopics);
                          }}
                          placeholder={t('cdTopicPlaceholder')}
                          className="bg-white"
                          dir={isRTL ? 'rtl' : 'ltr'}
                        />
                      </div>
                      {topics.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeTopic(topicIndex)}
                          className="mt-6"
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {topic.sections.map((section, sectionIndex) => (
                        <div key={sectionIndex} className="border border-slate-200 rounded-lg p-3 bg-white">
                          <div className={`flex gap-2 items-start mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <div className="flex-1">
                              <Label className="text-xs text-slate-500 mb-1">
                                {t('cdSectionLabel', { num: sectionIndex + 1 })}
                              </Label>
                              <Textarea
                                value={section.content}
                                onChange={(e) => {
                                  const newTopics = [...topics];
                                  newTopics[topicIndex].sections[sectionIndex].content = e.target.value;
                                  setTopics(newTopics);
                                }}
                                placeholder={t('cdSectionPlaceholder')}
                                className="bg-white"
                                rows={4}
                                dir={isRTL ? 'rtl' : 'ltr'}
                              />
                            </div>
                            {topic.sections.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removeSection(topicIndex, sectionIndex)}
                                className="mt-6"
                              >
                                <Trash2 className="w-4 h-4 text-red-500" />
                              </Button>
                            )}
                          </div>
                          <div className={`flex gap-2 ${isRTL ? 'justify-start' : 'justify-end'}`}>
                            {sectionIndex > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => mergeSections(topicIndex, sectionIndex)}
                              >
                                <Merge className={`w-3 h-3 ${isRTL ? 'ml-1' : 'mr-1'}`} />
                                {t('cdMergeUp')}
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => splitSection(topicIndex, sectionIndex)}
                            >
                              <Split className={`w-3 h-3 ${isRTL ? 'ml-1' : 'mr-1'}`} />
                              {t('cdSplit')}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <Button
                      type="button"
                      onClick={() => addSection(topicIndex)}
                      variant="outline"
                      size="sm"
                    >
                      <Plus className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                      {t('cdAddSection', { topic: topic.title || (language === 'he' ? 'נושא זה' : language === 'ar' ? 'هذا الموضوع' : 'this topic') })}
                    </Button>
                  </div>
                ))}

                <Button type="button" onClick={addTopic} variant="outline" size="sm">
                  <Plus className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {t('cdAddTopic')}
                </Button>
              </CardContent>
            </Card>

            <div className={`flex gap-3 ${isRTL ? 'justify-start flex-row-reverse' : 'justify-end'}`}>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(createPageUrl("Home"))}
                disabled={createDocMutation.isPending}
              >
                {t('cancel')}
              </Button>
              <Button
                type="submit"
                disabled={createDocMutation.isPending || importBlocked || !formData.title || !formData.urlName}
                className="bg-gradient-to-r from-blue-600 to-indigo-600"
              >
                {createDocMutation.isPending ? (
                  <>
                    <Loader2 className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'} animate-spin`} />
                    {t('cdCreating')}
                  </>
                ) : (
                  <>
                    <FileText className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                    {t('cdCreateDocument')}
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}