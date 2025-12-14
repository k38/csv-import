"use client";

import { useState, useRef, useEffect } from "react";
import { Upload, FileUp, Loader2, CheckCircle, AlertCircle, Sparkles, ArrowRight } from "lucide-react";
import clsx from "clsx";
import Papa from "papaparse";

// Type definitions
type WorkerMessage = {
  type: string;
  status?: string;
  result?: any;
  error?: string;
  id?: string;
};

type AuditChange = {
  col: string;
  original: string;
  fixed: string;
  rule: string;
}

type AuditRow = {
  rowId: number;
  original: string[];
  changes: AuditChange[];
  isValid: boolean;
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState("Idle");

  const [worker, setWorker] = useState<Worker | null>(null);

  const [csvData, setCsvData] = useState<string[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, { target: string; score: number }>>({});

  const [step, setStep] = useState<"upload" | "mapping" | "audit" | "review">("upload");
  const [auditResults, setAuditResults] = useState<AuditRow[]>([]);
  const [approvedRows, setApprovedRows] = useState<Set<number>>(new Set());

  // Initialize Worker
  useEffect(() => {
    const w = new Worker("/worker.js", { type: "module" });
    w.onmessage = (e) => {
      const { type, status } = e.data;
      if (type === "status" && status === "ready") {
        console.log("AI Worker Ready");
      }
    };
    w.postMessage({ type: "init" });
    setWorker(w);
    return () => w.terminate();
  }, []);

  // Upload handlers same as before
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
  };
  const handleFile = (file: File) => {
    if (file.type !== "text/csv") { alert("Please upload a CSV file"); return; }
    setFile(file);
    processCSV(file);
  };

  const processCSV = (file: File) => {
    setIsProcessing(true);
    setStatus("Reading CSV...");
    Papa.parse(file, {
      complete: (results) => {
        const data = results.data as string[][];
        if (data.length > 0) {
          const detectedHeaders = data[0];
          const rows = data.slice(1).filter((r: string[]) => r.length === detectedHeaders.length); // Simple filter
          setHeaders(detectedHeaders);
          setCsvData(rows);
          analyzeColumns(detectedHeaders);
        }
      },
      header: false,
    });
  };

  const analyzeColumns = (headers: string[]) => {
    if (!worker) return;
    setStatus("AI Analyzing Structure...");

    // Target columns same as before
    const targetColumns = [
      "顧客番号", "顧客名", "住所", "電話番号", "メールアドレス",
      "顧客ランク", "LINE ID", "性別", "生年月日", "会員日", "退会日"
    ];

    worker.postMessage({
      type: "analyze_columns",
      data: { headers, targetColumns },
      id: "mapping_task"
    });

    worker.onmessage = (e) => {
      const { type, result } = e.data;
      if (type === "analysis_result") {
        setMapping(result);
        setIsProcessing(false);
        setStep("mapping");
      }
    };
  };

  const startAudit = () => {
    if (!worker) return;
    setStep("audit");
    setIsProcessing(true);
    setStatus("Auditing & Cleaning Data...");
    setAuditResults([]);

    worker.postMessage({
      type: "audit_and_clean",
      data: { fullData: csvData, mapping, headers },
      id: "audit_task"
    });

    worker.onmessage = (e) => {
      const { type, result, results } = e.data;
      if (type === "audit_progress") {
        setAuditResults(prev => [...prev, result]);
      } else if (type === "audit_complete") {
        // Finalize
        setAuditResults(results); // Ensure we have all
        setIsProcessing(false);
        setStep("review");

        // Approve ALL rows by default (Optimistic UI)
        // User unchecks to exclude specific "bad" rows
        // Rows without issues are implicitly approved but we track them explicitly easiest
        const initialApproved = new Set<number>();
        csvData.forEach((_, idx) => initialApproved.add(idx));
        setApprovedRows(initialApproved);
      }
    };
  }

  const toggleApproval = (rowId: number) => {
    const newSet = new Set(approvedRows);
    if (newSet.has(rowId)) newSet.delete(rowId);
    else newSet.add(rowId);
    setApprovedRows(newSet);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 font-[family-name:var(--font-outfit)]">
      <div className="w-full max-w-6xl space-y-8">

        {/* Header */}
        <div className="text-center space-y-4 animate-fade-in">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm font-medium">
            <Sparkles className="w-4 h-4" />
            Client-side AI Powered
          </div>
          <h1 className="text-5xl font-bold tracking-tight text-white">Smart CSV Import</h1>
          <p className="text-xl text-slate-400 max-w-2xl mx-auto">
            Securely import your data with browser-based AI analysis.
            No data leaves your device until you say so.
          </p>
        </div>

        {/* STEP 1: UPLOAD */}
        {step === "upload" && !isProcessing && (
          <div
            className={clsx(
              "relative group cursor-pointer transition-all duration-300 ease-out h-64 rounded-3xl border-2 border-dashed glass-panel flex flex-col items-center justify-center gap-4 text-center p-8",
              isDragging ? "border-blue-500 bg-blue-500/5" : "border-slate-700 hover:border-slate-500 hover:bg-slate-800/50"
            )}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => document.getElementById('file-input')?.click()}
          >
            <div className="p-4 rounded-full bg-slate-800/50 group-hover:bg-blue-500/20 transition-colors">
              <Upload className="w-8 h-8 text-slate-400 group-hover:text-blue-400" />
            </div>
            <div className="space-y-1">
              <p className="text-lg font-medium text-slate-200">Drop your CSV here, or <span className="text-blue-400">browse</span></p>
              <p className="text-sm text-slate-500">Supports standard CSV files</p>
            </div>
            <input id="file-input" type="file" accept=".csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </div>
        )}

        {/* PROCESSING */}
        {isProcessing && (
          <div className="glass-panel rounded-3xl p-12 text-center space-y-6 animate-fade-in">
            <div className="relative w-16 h-16 mx-auto">
              <Loader2 className="w-16 h-16 text-blue-500 animate-spin" />
              <Sparkles className="absolute inset-0 m-auto w-6 h-6 text-purple-400 animate-pulse" />
            </div>
            <div className="space-y-2">
              <h3 className="text-2xl font-semibold text-white">{status}</h3>
              {step === "audit" && (
                <p className="text-slate-400">Found {auditResults.length} issues so far...</p>
              )}
              <p className="text-slate-400">Analyzing structure and data...</p>
            </div>
          </div>
        )}

        {/* STEP 2: MAPPING CONFIRMATION */}
        {step === "mapping" && (
          <div className="glass-panel rounded-3xl p-8 space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-semibold text-white">Confirm Column Mapping</h3>
              <button onClick={startAudit} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-colors flex items-center gap-2">
                Start Audit <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="grid gap-4">
              {headers.map((header) => {
                const match = mapping[header];
                return (
                  <div key={header} className="grid grid-cols-12 gap-4 items-center p-4 rounded-xl bg-slate-800/50 border border-slate-700/50">
                    <div className="col-span-5 text-slate-300 font-medium">{header}</div>
                    <div className="col-span-2 flex justify-center"><ArrowRight className="w-4 h-4 text-slate-500" /></div>
                    <div className="col-span-5">
                      {match ? (
                        <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                          <span className="text-sm font-medium">{match.target}</span>
                          <span className="text-xs opacity-70">{(match.score * 100).toFixed(0)}%</span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-700/50 border border-slate-600 border-dashed text-slate-400">
                          <span className="text-sm">Ignored</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: REVIEW */}
        {step === "review" && (
          <div className="space-y-6 animate-fade-in">
            <div className="glass-panel rounded-3xl p-8">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-semibold text-white flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-emerald-400" />
                  Audit Complete
                </h3>
                <div className="flex gap-4 text-sm">
                  <div className="text-slate-400">Total Rows: <span className="text-white">{csvData.length}</span></div>
                  <div className="text-slate-400">Issues: <span className="text-amber-400">{auditResults.length}</span></div>
                  <div className="text-slate-400">Excluded: <span className="text-red-400">{csvData.length - approvedRows.size}</span></div>
                </div>
              </div>

              <div className="space-y-4">
                {auditResults.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <CheckCircle className="w-12 h-12 mx-auto mb-4 text-emerald-500/50" />
                    <p>No data issues found! Perfect CSV.</p>
                  </div>
                ) : (
                  auditResults.map((res) => {
                    const isApproved = approvedRows.has(res.rowId);
                    return (
                      <div key={res.rowId} className={clsx(
                        "p-4 rounded-xl border transition-all duration-200",
                        isApproved ? "bg-slate-800/50 border-emerald-500/30" : "bg-red-900/10 border-red-500/30 opacity-70"
                      )}>
                        <div className="flex items-start gap-4">
                          <div className="pt-1">
                            <input
                              type="checkbox"
                              checked={isApproved}
                              onChange={() => toggleApproval(res.rowId)}
                              className="w-5 h-5 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </div>
                          <div className="flex-1 space-y-3">
                            <div className="flex justify-between">
                              <div className="text-sm text-slate-500">Row {res.rowId + 2}</div>
                              {!isApproved && <span className="text-xs font-bold text-red-400 px-2 py-0.5 rounded bg-red-900/20">EXCLUDED</span>}
                            </div>

                            {res.changes.map((change, idx) => (
                              <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                                <div className="space-y-1">
                                  <div className="text-xs text-slate-500 uppercase tracking-wider">{change.col}</div>
                                  <div className="text-red-300 line-through decoration-red-500/50">{change.original}</div>
                                </div>
                                <div className="space-y-1">
                                  <div className="text-xs text-emerald-500 uppercase tracking-wider flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" /> AI Proposed Fix
                                  </div>
                                  <div className={clsx(
                                    "font-mono px-2 py-1 rounded inline-block",
                                    isApproved ? "text-emerald-300 bg-emerald-950/30" : "text-slate-500 bg-slate-800"
                                  )}>
                                    {change.fixed}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex justify-end gap-4">
              <button
                onClick={() => { setFile(null); setStep("upload"); setAuditResults([]); setApprovedRows(new Set()); }}
                className="px-6 py-3 text-slate-400 hover:text-white transition-colors"
              >
                Discard & Start Over
              </button>
              <button
                className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium shadow-lg shadow-blue-500/20 transition-all hover:scale-105"
                onClick={() => {
                  const count = approvedRows.size;
                  const excluded = csvData.length - count;
                  const confirmMsg = `Importing ${count} rows.\n${excluded} rows will be EXCLUDED (sent to error report).\n\nProceed?`;
                  if (confirm(confirmMsg)) {
                    alert("Data ready for server upload!");
                  }
                }}
              >
                Import {approvedRows.size} Rows
              </button>
            </div>
          </div>
        )}

      </div>
    </main>
  );
}
