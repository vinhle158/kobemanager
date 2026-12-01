"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  Mic,
  MicOff,
  ImagePlus,
  X,
  Sparkles,
  Loader2,
  ShieldAlert,
  BarChart3,
} from "lucide-react";
import {
  analyzePrompt,
  confirmAiAction,
  cancelAiAction,
  undoAiAction,
  type QueryReportData,
} from "@/actions/ai-chat";
import type {
  ClarificationOption,
  ParsedAiAction,
} from "@/lib/gemini";
import {
  ConfirmationCard,
  type CardStatus,
} from "@/components/ConfirmationCard";
import type { SessionPayload } from "@/lib/auth";

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  imagePreview?: string;
  timestamp: string;
  clarificationOptions?: ClarificationOption[];
  queryResults?: QueryReportData[];
  permissionDenied?: string;
  confirmation?: {
    logId: string;
    actions: ParsedAiAction[];
    status: CardStatus;
    confirmedAt?: string;
    resultMessages?: string[];
    errorMessage?: string;
  };
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PROMPT_CHIPS: string[] = [
  "Lan làm 7h đến 15h",
  "Nhập 5 thùng mì ly, 4 thùng pepsi",
  "Chốt tủ cuối ngày còn 12 bò húc, 5 nước suối",
  "Ca sáng tiền máy 2tr3, nước 850k, ck 1tr2, chi mua đá 20k",
  "Hôm nay doanh thu và kho nước sao rồi?",
];

function formatTimeNow(): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

export function AiChatView({ user }: { user: SessionPayload }) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome",
      sender: "assistant",
      text: `Chào ${user.name}! Bạn có thể nhắn hoặc nói tự nhiên để chấm công theo giờ, nhập/kiểm kê kho nước, ghi doanh thu hoặc hỏi số liệu. Mọi thay đổi đều có thẻ xác nhận trước khi lưu.`,
      timestamp: formatTimeNow(),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    mimeType: string;
  } | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);

  const promptChips = useMemo(() => PROMPT_CHIPS, []);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) {
      setSpeechSupported(true);
    }
  }, []);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isAnalyzing]);

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = "vi-VN";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInputText(transcript);
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachedImage({
          dataUrl: reader.result,
          mimeType: file.type,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async (overrideText?: string) => {
    const textToSend = (overrideText ?? inputText).trim();
    const imageToSend = overrideText ? null : attachedImage;

    if ((!textToSend && !imageToSend) || isAnalyzing) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: textToSend || "Đã gửi hình ảnh",
      imagePreview: imageToSend?.dataUrl,
      timestamp: formatTimeNow(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) {
      setInputText("");
      setAttachedImage(null);
    }
    setIsAnalyzing(true);

    try {
      const res = await analyzePrompt({
        promptText: textToSend,
        imageBase64: imageToSend?.dataUrl ?? null,
        imageMimeType: imageToSend?.mimeType ?? null,
      });

      if (!res.success || !res.analysis) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            sender: "assistant",
            text: res.error || "Không thể phân tích yêu cầu lúc này.",
            timestamp: formatTimeNow(),
          },
        ]);
        return;
      }

      const { analysis, logId, queryResults, permissionDeniedMessage } = res;

      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "assistant",
        text: analysis.needs_clarification
          ? analysis.clarification_question || analysis.assistant_message
          : analysis.assistant_message,
        timestamp: formatTimeNow(),
        clarificationOptions: analysis.needs_clarification
          ? analysis.clarification_options
          : undefined,
        queryResults: queryResults?.length ? queryResults : undefined,
        permissionDenied: permissionDeniedMessage,
        confirmation:
          logId && analysis.actions.length > 0 && !queryResults?.length
            ? {
                logId,
                actions: analysis.actions,
                status: "pending",
              }
            : undefined,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "assistant",
          text: "Kết nối bị gián đoạn. Vui lòng thử lại.",
          timestamp: formatTimeNow(),
        },
      ]);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const updateConfirmationState = (
    logId: string,
    patch: Partial<NonNullable<ChatMessage["confirmation"]>>
  ) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.confirmation?.logId === logId
          ? { ...m, confirmation: { ...m.confirmation, ...patch } }
          : m
      )
    );
  };

  const handleConfirm = async (
    logId: string,
    editedActions: ParsedAiAction[]
  ) => {
    updateConfirmationState(logId, { status: "saving", errorMessage: undefined });
    const res = await confirmAiAction({ logId, actions: editedActions });
    if (!res.success) {
      updateConfirmationState(logId, {
        status: "pending",
        errorMessage: res.error || "Không thể lưu dữ liệu.",
      });
      return;
    }

    updateConfirmationState(logId, {
      status: "confirmed",
      confirmedAt: res.confirmedAt,
      resultMessages: res.resultMessages,
      errorMessage: undefined,
    });
  };

  const handleCancel = async (logId: string) => {
    await cancelAiAction(logId);
    updateConfirmationState(logId, { status: "cancelled" });
  };

  const handleUndo = async (logId: string) => {
    const res = await undoAiAction(logId);
    if (!res.success) {
      updateConfirmationState(logId, {
        errorMessage: res.error || "Không thể hoàn tác.",
      });
      return;
    }
    updateConfirmationState(logId, {
      status: "undone",
      errorMessage: undefined,
    });
  };

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {/* Prompt Chips (single-row horizontal scroll) */}
      <div className="mb-2 flex shrink-0 flex-nowrap gap-2 overflow-x-auto pb-1 no-scrollbar">
        {promptChips.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isAnalyzing}
            onClick={() => handleSend(chip)}
            className="touch-target shrink-0 whitespace-nowrap rounded-full border border-purple-200/60 bg-white/80 px-3.5 py-2 text-[13px] font-medium text-[#2A2235] shadow-xs backdrop-blur-md transition-colors hover:border-[#8E63DF]/40 hover:bg-[#F3EBFF] hover:text-[#7A4DD1] active:scale-[0.98] disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Chat Messages Feed */}
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain pr-0.5 pb-2">
        {messages.map((msg) => {
          const isUser = msg.sender === "user";
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              {/* Message Bubble */}
              <div
                className={`max-w-[88%] px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[78%] ${
                  isUser
                    ? "rounded-[20px] rounded-br-[6px] bg-gradient-to-br from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm shadow-[#8E63DF]/20"
                    : "rounded-[20px] rounded-bl-[6px] border border-purple-200/50 bg-white/85 text-[#2A2235] shadow-xs backdrop-blur-md"
                }`}
              >
                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Ảnh đính kèm"
                    className="mb-2 max-h-48 rounded-xl object-cover"
                  />
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>
              </div>

              {/* Clarification Quick Options */}
              {msg.clarificationOptions && msg.clarificationOptions.length > 0 && (
                <div className="mt-2 flex max-w-[90%] flex-wrap gap-2">
                  {msg.clarificationOptions.map((opt) => (
                    <button
                      key={opt.resolved_prompt}
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => handleSend(opt.resolved_prompt)}
                      className="touch-target rounded-xl border border-[#8E63DF]/35 bg-[#F3EBFF] px-3.5 py-2 text-[14px] font-semibold text-[#7A4DD1] transition-colors hover:bg-[#8E63DF]/15 active:scale-[0.98]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Permission Denied Banner */}
              {msg.permissionDenied && (
                <div className="mt-2 flex max-w-md items-start gap-2 rounded-2xl border border-[#E85D75]/30 bg-[#E85D75]/10 p-3 text-[13px] font-medium text-[#C93B54]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{msg.permissionDenied}</span>
                </div>
              )}

              {/* Query Report Cards */}
              {msg.queryResults && msg.queryResults.length > 0 && (
                <div className="mt-2 w-full max-w-md space-y-2.5">
                  {msg.queryResults.map((qr, idx) => (
                    <div key={idx} className="apple-card p-3.5">
                      <div className="mb-2 flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-[#8E63DF]" />
                        <h4 className="text-[14px] font-semibold text-[#2A2235]">
                          {qr.title}
                        </h4>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {qr.items.map((item, i) => {
                          const toneColor =
                            item.tone === "blue"
                              ? "text-[#7A4DD1]"
                              : item.tone === "green"
                              ? "text-[#1F9363]"
                              : item.tone === "orange"
                              ? "text-[#C47B1E]"
                              : item.tone === "red"
                              ? "text-[#C93B54]"
                              : "text-[#2A2235]";
                          return (
                            <div
                              key={i}
                              className="rounded-xl bg-[#F7F1FC] px-3 py-2"
                            >
                              <span className="block text-[11px] text-[#7A6F8A]">
                                {item.label}
                              </span>
                              <span
                                className={`tabular-nums text-[15px] font-bold ${toneColor}`}
                              >
                                {item.value}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {qr.details.length > 0 && (
                        <ul className="mt-2.5 space-y-1 border-t border-purple-200/50 pt-2 text-[13px] text-[#2A2235]/85">
                          {qr.details.map((d, di) => (
                            <li key={di} className="leading-snug">
                              • {d}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Confirmation Card */}
              {msg.confirmation && (
                <div className="mt-2 w-full">
                  <ConfirmationCard
                    logId={msg.confirmation.logId}
                    initialActions={msg.confirmation.actions}
                    status={msg.confirmation.status}
                    confirmedAt={msg.confirmation.confirmedAt}
                    resultMessages={msg.confirmation.resultMessages}
                    errorMessage={msg.confirmation.errorMessage}
                    onConfirm={handleConfirm}
                    onCancel={handleCancel}
                    onUndo={handleUndo}
                  />
                </div>
              )}

              <span className="mt-1 px-1 text-[11px] text-[#7A6F8A]">
                {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isAnalyzing && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-[20px] rounded-bl-[6px] border border-purple-200/50 bg-white/85 px-4 py-2.5 text-[14px] text-[#7A6F8A] shadow-xs backdrop-blur-md">
              <Loader2 className="h-4 w-4 animate-spin text-[#8E63DF]" />
              <span>KOBE AI đang phân tích...</span>
            </div>
          </div>
        )}

        <div ref={scrollAnchorRef} />
      </div>

      {/* Image Preview Bar */}
      {attachedImage && (
        <div className="mt-2 flex items-center gap-2 rounded-2xl border border-purple-200/50 bg-white/85 p-2 backdrop-blur-md">
          <img
            src={attachedImage.dataUrl}
            alt="Xem trước ảnh"
            className="h-12 w-12 rounded-xl object-cover"
          />
          <span className="flex-1 text-[13px] text-[#7A6F8A]">
            Ảnh hóa đơn / thiết bị đã sẵn sàng gửi
          </span>
          <button
            type="button"
            onClick={() => setAttachedImage(null)}
            className="touch-target inline-flex items-center justify-center rounded-xl text-[#7A6F8A] hover:bg-[#F3EBFF]"
            aria-label="Xóa ảnh"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Composer Bar (keyboard-safe, large Mic & Send buttons) */}
      <div className="mt-2 flex shrink-0 items-end gap-1.5 rounded-[26px] border border-purple-200/60 bg-white/85 p-1.5 shadow-[0_4px_20px_rgba(147,102,232,0.08)] backdrop-blur-xl">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageSelect}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isAnalyzing}
          className="touch-target inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#7A6F8A] transition-colors hover:bg-[#F3EBFF] hover:text-[#7A4DD1] active:scale-95 disabled:opacity-50"
          title="Đính kèm ảnh hóa đơn hoặc máy hỏng"
          aria-label="Đính kèm ảnh"
        >
          <ImagePlus className="h-5 w-5" />
        </button>

        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoiceInput}
            disabled={isAnalyzing}
            className={`touch-target inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 ${
              isListening
                ? "animate-pulse bg-[#E85D75] text-white"
                : "bg-[#F3EBFF]/70 text-[#2A2235] hover:bg-[#F3EBFF] hover:text-[#7A4DD1]"
            }`}
            title={isListening ? "Dừng ghi âm" : "Nhập bằng giọng nói"}
            aria-label="Nhập bằng giọng nói"
          >
            {isListening ? (
              <MicOff className="h-5 w-5" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>
        )}

        <textarea
          rows={1}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder={
            isListening
              ? "Đang nghe tiếng Việt..."
              : "Nhắn cho KOBE AI..."
          }
          className="max-h-28 min-h-[44px] flex-1 resize-none bg-transparent px-1.5 py-2.5 text-base leading-snug text-[#2A2235] placeholder:text-[#7A6F8A] focus:outline-none"
        />

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={isAnalyzing || (!inputText.trim() && !attachedImage)}
          className="touch-target inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#8E63DF] to-[#DF6FA2] text-white shadow-sm shadow-[#8E63DF]/25 transition-all hover:opacity-95 active:scale-95 disabled:bg-[#E8DDF5] disabled:bg-none disabled:text-[#7A6F8A] disabled:shadow-none"
          aria-label="Gửi tin nhắn"
        >
          {isAnalyzing ? (
            <Sparkles className="h-5 w-5 animate-pulse" />
          ) : (
            <Send className="h-5 w-5" />
          )}
        </button>
      </div>
    </div>
  );
}
