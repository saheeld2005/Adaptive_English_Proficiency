// Small wrappers around the browser's built-in Web Speech API.
// Text-to-speech works in all modern browsers; speech recognition only in Chrome and Edge,
// and only on https:// or localhost.

export const LOCALES = {
  English: 'en-US',
  German: 'de-DE',
  French: 'fr-FR',
  Japanese: 'ja-JP',
  Spanish: 'es-ES',
};

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export function canSpeak() {
  return 'speechSynthesis' in window;
}

export function canListen() {
  return Boolean(Recognition);
}

// Reads a sentence out loud in the right accent. A lower rate is the "slow" button.
export function speak(text, language, rate = 0.9) {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel(); // stop anything that is still playing
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LOCALES[language] || 'en-US';
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
}

// Listens for one phrase and resolves with what the browser heard ('' if nothing).
export function listen(language) {
  return new Promise((resolve, reject) => {
    const recognition = new Recognition();
    recognition.lang = LOCALES[language] || 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => resolve(event.results[0][0].transcript);
    recognition.onerror = (event) => reject(new Error(event.error));
    // Fires after onresult too; resolving a second time does nothing.
    recognition.onend = () => resolve('');

    recognition.start();
  });
}
