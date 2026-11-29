import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Coins, Gift, Send, Loader2, AlertCircle, CheckCircle, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";

const LABELS = {
  he: {
    title: "נקודות",
    description: "המאזן האישי שלך משותף לכל המסמכים",
    transfer: "העברת נקודות",
    grant: "הענקת נקודות",
    grantBadge: "אדמין מסמך",
    grantHint: "כאדמין של מסמך אפשר להעניק נקודות ללא הגבלה",
    amount: "כמות נקודות",
    balance: "היתרה שלך",
    after: "היתרה שתישאר",
    unlimited: "ללא הגבלה",
    continue: "המשך לאישור",
    back: "חזרה",
    confirm: "אישור",
    confirmTransfer: (amount, name) => `להעביר ${amount} נקודות אל ${name}?`,
    confirmGrant: (amount, name) => `להעניק ${amount} נקודות אל ${name}?`,
    successTransfer: (amount, name) => `הועברו ${amount} נקודות אל ${name}`,
    successGrant: (amount, name) => `הוענקו ${amount} נקודות אל ${name}`,
    newBalance: "היתרה החדשה שלך",
    insufficient: "אין לך מספיק נקודות להעברה הזו",
    invalid: "יש להזין מספר נקודות שלם וחיובי",
    failed: "הפעולה נכשלה. נסו שוב",
    notAdmin: "רק אדמין של מסמך יכול להעניק נקודות",
    amountCap: "עד 100,000 נקודות בהענקה אחת",
    close: "סגירה",
  },
  ar: {
    title: "النقاط",
    description: "رصيدك الشخصي مشترك بين جميع الوثائق",
    transfer: "تحويل نقاط",
    grant: "منح نقاط",
    grantBadge: "مشرف وثيقة",
    grantHint: "كمشرف على وثيقة يمكنك منح نقاط بلا حدود",
    amount: "عدد النقاط",
    balance: "رصيدك",
    after: "الرصيد المتبقي",
    unlimited: "بلا حدود",
    continue: "متابعة للتأكيد",
    back: "رجوع",
    confirm: "تأكيد",
    confirmTransfer: (amount, name) => `تحويل ${amount} نقطة إلى ${name}؟`,
    confirmGrant: (amount, name) => `منح ${amount} نقطة إلى ${name}؟`,
    successTransfer: (amount, name) => `تم تحويل ${amount} نقطة إلى ${name}`,
    successGrant: (amount, name) => `تم منح ${amount} نقطة إلى ${name}`,
    newBalance: "رصيدك الجديد",
    insufficient: "لا يوجد رصيد كافٍ لهذا التحويل",
    invalid: "أدخل عددًا صحيحًا وموجبًا من النقاط",
    failed: "فشلت العملية. حاول مرة أخرى",
    notAdmin: "مشرف الوثيقة فقط يمكنه منح النقاط",
    amountCap: "حتى 100,000 نقطة في المنح الواحد",
    close: "إغلاق",
  },
  en: {
    title: "Points",
    description: "Your personal balance is shared across all documents",
    transfer: "Transfer points",
    grant: "Grant points",
    grantBadge: "Document admin",
    grantHint: "As a document admin you can grant points without limit",
    amount: "Number of points",
    balance: "Your balance",
    after: "Balance left",
    unlimited: "No limit",
    continue: "Continue",
    back: "Back",
    confirm: "Confirm",
    confirmTransfer: (amount, name) => `Transfer ${amount} points to ${name}?`,
    confirmGrant: (amount, name) => `Grant ${amount} points to ${name}?`,
    successTransfer: (amount, name) => `${amount} points transferred to ${name}`,
    successGrant: (amount, name) => `${amount} points granted to ${name}`,
    newBalance: "Your new balance",
    insufficient: "You do not have enough points for this transfer",
    invalid: "Enter a whole, positive number of points",
    failed: "The action failed. Please try again",
    notAdmin: "Only a document admin can grant points",
    amountCap: "Up to 100,000 points per grant",
    close: "Close",
  },
};

const ERROR_CODES = {
  INSUFFICIENT_POINTS: "insufficient",
  INVALID_AMOUNT: "invalid",
  CANNOT_TRANSFER_TO_SELF: "invalid",
  AMOUNT_EXCEEDS_CAP: "amountCap",
  NOT_DOCUMENT_ADMIN: "notAdmin",
  RECIPIENT_NOT_FOUND: "failed",
};

export default function PointsTransferCard({ recipient, currentUser }) {
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState(null);
  const [step, setStep] = useState("form");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const L = LABELS[language] || LABELS.en;
  const balance = currentUser?.points ?? 1000;

  const { data: adminRows = [] } = useQuery({
    queryKey: ["documentAdminRows", currentUser?.id],
    queryFn: () => base44.entities.DocumentAdmin.filter({ userId: currentUser.id }, "-created_date", 1),
    enabled: !!currentUser?.id,
    staleTime: 5 * 60 * 1000,
  });
  const isDocumentAdmin = adminRows.length > 0;

  if (!currentUser || !recipient?.id || recipient.id === currentUser.id) return null;

  const value = parseInt(amount, 10);
  const amountIsValid =
    Number.isFinite(value) &&
    value > 0 &&
    (mode === "grant" || value <= balance);

  const openDialog = (nextMode) => {
    setMode(nextMode);
    setStep("form");
    setAmount("");
    setError(null);
    setResult(null);
  };

  const closeDialog = () => {
    setMode(null);
    setStep("form");
    setAmount("");
    setError(null);
    setResult(null);
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await base44.functions.invoke(
        mode === "grant" ? "grantPoints" : "transferPoints",
        {
          recipientUserId: recipient.id,
          amount: value,
          requestId: crypto.randomUUID(),
        }
      );
      if (res.data?.error) {
        setError(L[ERROR_CODES[res.data.error]] || L.failed);
        setStep("form");
        return;
      }
      setResult({ amount: value, balance: res.data?.balance });
      queryClient.invalidateQueries({ queryKey: ["currentUser"] });
      queryClient.invalidateQueries({ queryKey: ["pointsTransactions", currentUser.id] });
      queryClient.invalidateQueries({ queryKey: ["pointsTransactionsRecent", currentUser.id] });
    } catch (err) {
      const code = err?.response?.data?.error || err?.message;
      setError(L[ERROR_CODES[code]] || L.failed);
      setStep("form");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="bg-white overflow-hidden w-full max-w-full">
      <CardHeader className="p-3 md:p-6">
        <div className="flex items-center gap-2">
          <Coins className="w-5 h-5 text-amber-600" />
          <CardTitle className="break-words">{L.title}</CardTitle>
          {isDocumentAdmin && (
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 text-xs">
              {L.grantBadge}
            </Badge>
          )}
        </div>
        <CardDescription className="break-words">{L.description}</CardDescription>
      </CardHeader>
      <CardContent className="p-3 md:p-6 pt-0 md:pt-0 space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <Button
            onClick={() => openDialog("transfer")}
            className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
          >
            <Send className="w-4 h-4 me-2" />
            {L.transfer}
          </Button>
          {isDocumentAdmin && (
            <Button
              onClick={() => openDialog("grant")}
              className="flex-1 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700"
            >
              <Gift className="w-4 h-4 me-2" />
              {L.grant}
            </Button>
          )}
        </div>
        {isDocumentAdmin && (
          <p className="text-xs text-slate-500">{L.grantHint}</p>
        )}
      </CardContent>

      <Dialog open={!!mode} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {mode === "grant" ? <Gift className="w-5 h-5 text-amber-600" /> : <Send className="w-5 h-5 text-blue-600" />}
              {mode === "grant" ? L.grant : L.transfer}
            </DialogTitle>
            <DialogDescription>{recipient.name}</DialogDescription>
          </DialogHeader>

          {result ? (
            <div className="space-y-4">
              <Alert className="bg-green-50 border-green-200">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800">
                  {mode === "grant"
                    ? L.successGrant(result.amount, recipient.name)
                    : L.successTransfer(result.amount, recipient.name)}
                </AlertDescription>
              </Alert>
              {typeof result.balance === "number" && (
                <p className="text-sm text-slate-600">
                  {L.newBalance}: <span className="font-bold text-slate-900">{result.balance}</span>
                </p>
              )}
              <Button onClick={closeDialog} variant="outline" className="w-full">
                {L.close}
              </Button>
            </div>
          ) : step === "form" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">{L.balance}</span>
                <span className="font-bold text-slate-900">{balance}</span>
              </div>
              <div>
                <Label htmlFor="points-amount">{L.amount}</Label>
                <Input
                  id="points-amount"
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 text-lg"
                  autoFocus
                />
              </div>
              <div className="flex gap-2">
                {[50, 100, 250].map((quick) => (
                  <Button
                    key={quick}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={mode === "transfer" && quick > balance}
                    onClick={() => setAmount(String(quick))}
                  >
                    {quick}
                  </Button>
                ))}
              </div>
              {mode === "grant" ? (
                <p className="text-xs text-slate-500">{L.unlimited}</p>
              ) : (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{L.after}</span>
                  <span className="font-semibold text-slate-900">
                    {amountIsValid ? balance - value : balance}
                  </span>
                </div>
              )}
              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Button
                className="w-full"
                disabled={!amountIsValid}
                onClick={() => setStep("confirm")}
              >
                {L.continue}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-base text-slate-800">
                {mode === "grant"
                  ? L.confirmGrant(value, recipient.name)
                  : L.confirmTransfer(value, recipient.name)}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setStep("form")} disabled={submitting}>
                  <ArrowLeft className="w-4 h-4 me-2" />
                  {L.back}
                </Button>
                <Button
                  className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600"
                  onClick={handleConfirm}
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : L.confirm}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}