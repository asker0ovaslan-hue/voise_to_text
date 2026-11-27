import { useState, useRef, useEffect, useCallback } from "react";

// Типы для Web Speech API
interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition: new () => SpeechRecognitionInstance;
  }
}

type Language = "ru-RU" | "en-US" | "en-GB";

interface LanguageOption {
  value: Language;
  label: string;
  flag: string;
}

const LANGUAGES: LanguageOption[] = [
  { value: "ru-RU", label: "Русский", flag: "🇷🇺" },
  { value: "en-US", label: "English (US)", flag: "🇺🇸" },
  { value: "en-GB", label: "English (UK)", flag: "🇬🇧" },
];

export default function App() {
  const [isListening, setIsListening] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [language, setLanguage] = useState<Language>("ru-RU");
  const [status, setStatus] = useState("Готово к работе");
  const [statusType, setStatusType] = useState<"idle" | "listening" | "error">("idle");
  const [toast, setToast] = useState("");
  const [isSupported, setIsSupported] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isListeningRef = useRef(false);
  const transcriptRef = useRef<HTMLDivElement>(null);

  // Проверка поддержки браузера
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsSupported(false);
    }
  }, []);

  // Создание экземпляра распознавания
  const createRecognition = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          setFinalTranscript((prev) => prev + transcript + " ");
        } else {
          interim += transcript;
        }
      }
      setInterimTranscript(interim);
    };

    recognition.onstart = () => {
      isListeningRef.current = true;
      setIsListening(true);
      setStatus("Слушаю...");
      setStatusType("listening");
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      switch (event.error) {
        case "no-speech":
          setStatus("Речь не обнаружена. Попробуйте ещё раз.");
          setStatusType("error");
          break;
        case "audio-capture":
          setStatus("Микрофон не найден. Проверьте подключение.");
          setStatusType("error");
          break;
        case "not-allowed":
          setStatus("Доступ к микрофону запрещён. Разрешите доступ в настройках браузера.");
          setStatusType("error");
          break;
        case "network":
          setStatus("Ошибка сети. Проверьте подключение к интернету.");
          setStatusType("error");
          break;
        default:
          setStatus(`Ошибка: ${event.error}`);
          setStatusType("error");
      }

      if (event.error !== "aborted" && event.error !== "no-speech") {
        isListeningRef.current = false;
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      if (isListeningRef.current) {
        try {
          recognition.start();
        } catch {
          isListeningRef.current = false;
          setIsListening(false);
          setStatus("Готово к работе");
          setStatusType("idle");
        }
      } else {
        setIsListening(false);
        setStatus("Готово к работе");
        setStatusType("idle");
      }
    };

    return recognition;
  }, [language]);

  const startListening = () => {
    if (!isSupported) return;

    // Сохраняем отредактированный текст
    if (transcriptRef.current) {
      const editedText = transcriptRef.current.innerText;
      if (editedText && editedText !== finalTranscript) {
        setFinalTranscript(editedText + " ");
      }
    }

    const recognition = createRecognition();
    if (!recognition) return;

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      recognition.stop();
      setTimeout(() => {
        try {
          recognition.start();
        } catch {
          setStatus("Не удалось запустить распознавание");
          setStatusType("error");
        }
      }, 200);
    }
  };

  const stopListening = () => {
    isListeningRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setStatus("Готово к работе");
    setStatusType("idle");
  };

  const handleLanguageChange = (newLang: Language) => {
    if (isListening) {
      stopListening();
    }
    setLanguage(newLang);
  };

  const copyTranscript = async () => {
    if (!finalTranscript.trim()) {
      showToast("Нет текста для копирования");
      return;
    }

    try {
      await navigator.clipboard.writeText(finalTranscript.trim());
      showToast("✅ Текст скопирован в буфер обмена!");
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = finalTranscript.trim();
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      showToast("✅ Текст скопирован!");
    }
  };

  const clearTranscript = () => {
    setFinalTranscript("");
    setInterimTranscript("");
    showToast("🗑️ Текст очищен");
  };

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 3000);
  };

  // Авто-скролл вниз
  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [finalTranscript, interimTranscript]);

  if (!isSupported) {
    return (
      <div className="min-h-screen bg-[#0f0f1a] flex items-center justify-center p-5">
        <div className="max-w-lg w-full bg-[#1a1a2e] rounded-2xl p-8 text-center border border-[#2a2a4a]">
          <div className="text-5xl mb-4">⚠️</div>
          <h1 className="text-2xl font-bold text-white mb-4">Браузер не поддерживается</h1>
          <p className="text-gray-400">
            Ваш браузер не поддерживает Web Speech API. Пожалуйста, используйте Google Chrome, Microsoft Edge или Safari.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f0f1a] flex items-start justify-center p-5">
      <div className="max-w-[700px] w-full bg-[#1a1a2e] rounded-2xl p-6 sm:p-8 shadow-[0_10px_40px_rgba(0,0,0,0.3)] border border-[#2a2a4a]">
        {/* Header */}
        <header className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-bold bg-gradient-to-r from-[#6c5ce7] to-[#00b894] bg-clip-text text-transparent mb-1">
            🎙️ Голос в Текст
          </h1>
          <p className="text-gray-500 text-sm">Speech-to-Text Converter</p>
        </header>

        {/* Controls */}
        <div className="flex flex-wrap gap-4 items-center justify-center mb-5">
          <div className="flex items-center gap-2">
            <label htmlFor="language" className="text-sm text-gray-400">
              Язык:
            </label>
            <select
              id="language"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as Language)}
              className="bg-[#16213e] text-gray-200 border border-[#2a2a4a] px-4 py-2.5 rounded-xl text-sm cursor-pointer outline-none focus:border-[#6c5ce7] transition-colors"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.flag} {lang.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={startListening}
            disabled={isListening}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#6c5ce7] to-[#5a4bd1] text-white rounded-xl font-semibold text-sm shadow-[0_4px_15px_rgba(108,92,231,0.3)] hover:shadow-[0_6px_20px_rgba(108,92,231,0.4)] hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:transform-none"
          >
            <span className="text-lg">🎤</span>
            Начать запись
          </button>

          <button
            onClick={stopListening}
            disabled={!isListening}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#e74c3c] to-[#c0392b] text-white rounded-xl font-semibold text-sm shadow-[0_4px_15px_rgba(231,76,60,0.3)] hover:shadow-[0_6px_20px_rgba(231,76,60,0.4)] hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:transform-none"
          >
            <span className="text-lg">⏹️</span>
            Остановить
          </button>
        </div>

        {/* Status */}
        <div className="flex items-center justify-center gap-2.5 p-3 mb-5 bg-[#16213e] rounded-xl border border-[#2a2a4a]">
          <span
            className={`w-2.5 h-2.5 rounded-full transition-colors ${
              statusType === "listening"
                ? "bg-[#e74c3c] animate-pulse"
                : statusType === "error"
                ? "bg-[#e74c3c]"
                : "bg-[#00b894]"
            }`}
          />
          <span className="text-sm text-gray-400">{status}</span>
        </div>

        {/* Waveform Animation */}
        <div className={`flex justify-center items-center gap-0.5 h-12 mb-5 transition-opacity duration-300 ${isListening ? "opacity-100" : "opacity-30"}`}>
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className={`w-1 rounded-sm bg-gradient-to-t from-[#6c5ce7] to-[#00b894] ${
                isListening ? "animate-[wave_0.8s_ease-in-out_infinite]" : "h-2.5"
              }`}
              style={isListening ? { animationDelay: `${i * 0.08}s` } : {}}
            />
          ))}
        </div>

        {/* Transcript */}
        <div className="bg-[#16213e] rounded-2xl border border-[#2a2a4a] overflow-hidden mb-5">
          <div className="flex flex-wrap justify-between items-center p-4 border-b border-[#2a2a4a] bg-[rgba(108,92,231,0.05)]">
            <h2 className="text-sm font-semibold text-gray-200">Распознанный текст</h2>
            <div className="flex gap-2">
              <button
                onClick={copyTranscript}
                className="bg-[#1a1a2e] text-gray-300 border border-[#2a2a4a] px-3 py-1.5 rounded-lg text-xs cursor-pointer hover:bg-[#6c5ce7] hover:border-[#6c5ce7] transition-all"
              >
                📋 Копировать
              </button>
              <button
                onClick={clearTranscript}
                className="bg-[#1a1a2e] text-gray-300 border border-[#2a2a4a] px-3 py-1.5 rounded-lg text-xs cursor-pointer hover:bg-[#6c5ce7] hover:border-[#6c5ce7] transition-all"
              >
                🗑️ Очистить
              </button>
            </div>
          </div>

          <div
            ref={transcriptRef}
            contentEditable
            suppressContentEditableWarning
            className="min-h-[200px] max-h-[400px] overflow-y-auto p-5 text-lg leading-relaxed text-gray-200 outline-none"
          >
            {finalTranscript || (
              <span className="text-gray-500 italic">
                Нажмите &quot;Начать запись&quot; и начните говорить...
              </span>
            )}
          </div>

          {interimTranscript && (
            <div className="px-5 pb-4 text-base italic text-gray-500">
              {interimTranscript}
            </div>
          )}
        </div>

        {/* Tips */}
        <div className="bg-[#16213e] rounded-xl p-5 border border-[#2a2a4a] mb-5">
          <h3 className="text-sm font-semibold text-gray-200 mb-2.5">💡 Подсказки:</h3>
          <ul className="space-y-1">
            {[
              "Используйте Chrome, Edge или Safari для лучшей совместимости",
              "Говорите чётко и не слишком быстро",
              "Текст можно редактировать прямо в поле результата",
              "Поддерживается непрерывное распознавание речи",
            ].map((tip, i) => (
              <li key={i} className="text-xs text-gray-400 pl-5 relative before:content-['✓'] before:absolute before:left-0 before:text-[#00b894]">
                {tip}
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <footer className="text-center pt-4 border-t border-[#2a2a4a]">
          <p className="text-xs text-gray-500">Работает на основе Web Speech API</p>
        </footer>
      </div>

      {/* Toast */}
      <div
        className={`fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#6c5ce7] text-white px-6 py-3 rounded-xl text-sm shadow-lg transition-all duration-400 z-50 pointer-events-none ${
          toast ? "translate-y-0 opacity-100" : "translate-y-24 opacity-0"
        }`}
      >
        {toast}
      </div>
    </div>
  );
}
