"""
Голос в Текст — Speech to Text
Десктопное приложение для распознавания речи.
Поддерживает русский и английский языки.

Для запуска:  python voice_to_text.py
Для сборки в .exe:  pip install pyinstaller && pyinstaller --onefile --windowed voice_to_text.py
"""

import tkinter as tk
from tkinter import ttk, scrolledtext, messagebox
import threading
import queue
import speech_recognition as sr


class VoiceToTextApp:
    def __init__(self, root):
        self.root = root
        self.root.title("🎙️ Голос в Текст — Speech to Text")
        self.root.geometry("700x600")
        self.root.configure(bg="#1a1a2e")
        self.root.minsize(600, 500)

        # Состояние
        self.is_listening = False
        self.recognizer = sr.Recognizer()
        self.microphone = sr.Microphone()
        self.listen_thread = None
        self.text_queue = queue.Queue()

        # Настройка стиля
        self.setup_styles()

        # Создание интерфейса
        self.create_widgets()

        # Обработка очереди текста
        self.process_queue()

        # Закрытие окна
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)

    def setup_styles(self):
        """Настройка стилей ttk"""
        style = ttk.Style()
        style.theme_use("clam")

        style.configure("Title.TLabel",
                        font=("Segoe UI", 18, "bold"),
                        foreground="#6c5ce7",
                        background="#1a1a2e")

        style.configure("Subtitle.TLabel",
                        font=("Segoe UI", 10),
                        foreground="#888888",
                        background="#1a1a2e")

        style.configure("Status.TLabel",
                        font=("Segoe UI", 10),
                        foreground="#00b894",
                        background="#16213e")

        style.configure("Listening.TLabel",
                        font=("Segoe UI", 10),
                        foreground="#e74c3c",
                        background="#16213e")

        style.configure("Start.TButton",
                        font=("Segoe UI", 11, "bold"),
                        foreground="white",
                        background="#6c5ce7")

        style.configure("Stop.TButton",
                        font=("Segoe UI", 11, "bold"),
                        foreground="white",
                        background="#e74c3c")

        style.configure("Small.TButton",
                        font=("Segoe UI", 9),
                        foreground="white",
                        background="#2a2a4a")

        style.map("Start.TButton",
                  background=[("active", "#5a4bd1"), ("disabled", "#3a3a5a")])
        style.map("Stop.TButton",
                  background=[("active", "#c0392b"), ("disabled", "#3a3a5a")])
        style.map("Small.TButton",
                  background=[("active", "#6c5ce7")])

    def create_widgets(self):
        """Создание виджетов интерфейса"""
        # Главный контейнер
        main_frame = tk.Frame(self.root, bg="#1a1a2e", padx=20, pady=15)
        main_frame.pack(fill=tk.BOTH, expand=True)

        # Заголовок
        title_frame = tk.Frame(main_frame, bg="#1a1a2e")
        title_frame.pack(fill=tk.X, pady=(0, 15))

        ttk.Label(title_frame, text="🎙️ Голос в Текст",
                  style="Title.TLabel").pack()
        ttk.Label(title_frame, text="Speech-to-Text Converter",
                  style="Subtitle.TLabel").pack()

        # Панель управления
        control_frame = tk.Frame(main_frame, bg="#1a1a2e")
        control_frame.pack(fill=tk.X, pady=(0, 10))

        # Выбор языка
        lang_frame = tk.Frame(control_frame, bg="#1a1a2e")
        lang_frame.pack(side=tk.LEFT, padx=(0, 10))

        tk.Label(lang_frame, text="Язык:", font=("Segoe UI", 10),
                 bg="#1a1a2e", fg="#888888").pack(side=tk.LEFT, padx=(0, 5))

        self.language_var = tk.StringVar(value="ru-RU")
        self.language_combo = ttk.Combobox(
            lang_frame,
            textvariable=self.language_var,
            values=["ru-RU — Русский", "en-US — English (US)", "en-GB — English (UK)"],
            state="readonly",
            width=20,
            font=("Segoe UI", 10)
        )
        self.language_combo.current(0)
        self.language_combo.pack(side=tk.LEFT)

        # Кнопки управления
        btn_frame = tk.Frame(control_frame, bg="#1a1a2e")
        btn_frame.pack(side=tk.RIGHT)

        self.start_btn = ttk.Button(btn_frame, text="🎤 Начать запись",
                                    style="Start.TButton",
                                    command=self.start_listening)
        self.start_btn.pack(side=tk.LEFT, padx=(0, 5))

        self.stop_btn = ttk.Button(btn_frame, text="⏹️ Остановить",
                                   style="Stop.TButton",
                                   command=self.stop_listening,
                                   state=tk.DISABLED)
        self.stop_btn.pack(side=tk.LEFT)

        # Статус
        status_frame = tk.Frame(main_frame, bg="#16213e", padx=10, pady=8)
        status_frame.pack(fill=tk.X, pady=(0, 10))

        self.status_label = ttk.Label(status_frame, text="● Готово к работе",
                                      style="Status.TLabel")
        self.status_label.pack()

        # Текстовое поле
        text_header = tk.Frame(main_frame, bg="#1a1a2e")
        text_header.pack(fill=tk.X, pady=(0, 5))

        tk.Label(text_header, text="Распознанный текст:",
                 font=("Segoe UI", 10, "bold"),
                 bg="#1a1a2e", fg="#e0e0e0").pack(side=tk.LEFT)

        btn_actions = tk.Frame(text_header, bg="#1a1a2e")
        btn_actions.pack(side=tk.RIGHT)

        ttk.Button(btn_actions, text="📋 Копировать",
                   style="Small.TButton",
                   command=self.copy_text).pack(side=tk.LEFT, padx=(0, 5))

        ttk.Button(btn_actions, text="🗑️ Очистить",
                   style="Small.TButton",
                   command=self.clear_text).pack(side=tk.LEFT)

        # Поле для текста
        self.text_area = scrolledtext.ScrolledText(
            main_frame,
            wrap=tk.WORD,
            font=("Segoe UI", 12),
            bg="#16213e",
            fg="#e0e0e0",
            insertbackground="#e0e0e0",
            relief=tk.FLAT,
            padx=15,
            pady=15,
            height=12
        )
        self.text_area.pack(fill=tk.BOTH, expand=True, pady=(0, 10))

        # Подсказки
        tips_frame = tk.Frame(main_frame, bg="#16213e", padx=15, pady=10)
        tips_frame.pack(fill=tk.X)

        tk.Label(tips_frame, text="💡 Подсказки:",
                 font=("Segoe UI", 9, "bold"),
                 bg="#16213e", fg="#e0e0e0",
                 anchor="w").pack(fill=tk.X)

        tips = [
            "Говорите чётко и не слишком быстро",
            "Текст можно редактировать прямо в поле",
            "Поддерживается русский и английский языки",
            "Для сборки в .exe: pyinstaller --onefile --windowed voice_to_text.py"
        ]
        for tip in tips:
            tk.Label(tips_frame, text=f"  ✓ {tip}",
                     font=("Segoe UI", 8),
                     bg="#16213e", fg="#888888",
                     anchor="w").pack(fill=tk.X)

    def get_language_code(self):
        """Получить код языка из combobox"""
        selection = self.language_var.get()
        return selection.split(" — ")[0]

    def start_listening(self):
        """Начать прослушивание микрофона"""
        if self.is_listening:
            return

        self.is_listening = True
        self.start_btn.configure(state=tk.DISABLED)
        self.stop_btn.configure(state=tk.NORMAL)
        self.language_combo.configure(state=tk.DISABLED)
        self.status_label.configure(text="● Слушаю... Говорите!",
                                    style="Listening.TLabel")

        # Запуск потока прослушивания
        self.listen_thread = threading.Thread(target=self.listen_loop, daemon=True)
        self.listen_thread.start()

    def stop_listening(self):
        """Остановить прослушивание"""
        self.is_listening = False
        self.start_btn.configure(state=tk.NORMAL)
        self.stop_btn.configure(state=tk.DISABLED)
        self.language_combo.configure(state="readonly")
        self.status_label.configure(text="● Готово к работе",
                                    style="Status.TLabel")

    def listen_loop(self):
        """Цикл прослушивания микрофона в отдельном потоке"""
        lang = self.get_language_code()

        # Настройка распознавателя
        self.recognizer.energy_threshold = 300
        self.recognizer.dynamic_energy_threshold = True

        with self.microphone as source:
            self.recognizer.adjust_for_ambient_noise(source, duration=0.5)

            while self.is_listening:
                try:
                    # Слушаем аудио
                    audio = self.recognizer.listen(source, timeout=5, phrase_time_limit=15)

                    # Распознавание
                    try:
                        text = self.recognizer.recognize_google(audio, language=lang)
                        if text:
                            self.text_queue.put(text)
                    except sr.UnknownValueError:
                        # Речь не распознана — продолжаем слушать
                        pass
                    except sr.RequestError as e:
                        self.text_queue.put(f"__ERROR__:Ошибка сервиса: {e}")

                except sr.WaitTimeoutError:
                    # Таймаут — продолжаем слушать
                    continue
                except Exception as e:
                    if self.is_listening:
                        self.text_queue.put(f"__ERROR__:Ошибка: {e}")

    def process_queue(self):
        """Обработка очереди распознанного текста"""
        try:
            while True:
                text = self.text_queue.get_nowait()
                if text.startswith("__ERROR__:"):
                    error_msg = text.replace("__ERROR__:", "")
                    self.status_label.configure(
                        text=f"● {error_msg}",
                        style="Listening.TLabel"
                    )
                else:
                    # Добавляем текст в поле
                    current = self.text_area.get("1.0", tk.END).strip()
                    if current:
                        self.text_area.insert(tk.END, " " + text)
                    else:
                        self.text_area.insert(tk.END, text)
                    self.text_area.see(tk.END)
        except queue.Empty:
            pass

        # Повторяем обработку каждые 100мс
        self.root.after(100, self.process_queue)

    def copy_text(self):
        """Копировать текст в буфер обмена"""
        text = self.text_area.get("1.0", tk.END).strip()
        if not text:
            messagebox.showinfo("Копирование", "Нет текста для копирования")
            return

        self.root.clipboard_clear()
        self.root.clipboard_append(text)
        self.status_label.configure(text="● Текст скопирован!",
                                    style="Status.TLabel")
        self.root.after(2000, lambda: self.status_label.configure(
            text="● Готово к работе", style="Status.TLabel"))

    def clear_text(self):
        """Очистить текстовое поле"""
        self.text_area.delete("1.0", tk.END)

    def on_close(self):
        """Обработка закрытия окна"""
        self.is_listening = False
        self.root.destroy()


def main():
    root = tk.Tk()
    app = VoiceToTextApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()
