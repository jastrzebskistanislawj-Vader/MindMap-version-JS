function showConfirmation(question, details = '') {
    return new Promise((resolve) => {
        const overlay = document.getElementById('custom-prompt-overlay');
        const promptEl = document.getElementById('custom-prompt');
        const questionEl = document.getElementById('prompt-question');
        const inputEl = document.getElementById('prompt-input');
        const okBtn = document.getElementById('prompt-ok-btn');
        const cancelBtn = document.getElementById('prompt-cancel-btn');

        // Ustaw treść pytania i szczegóły
        questionEl.innerHTML = `${question}<br><br><pre style="margin: 0; font-family: inherit; white-space: pre-wrap;">${details}</pre>`;
        
        // Ukryj pole tekstowe, bo nie jest potrzebne w potwierdzeniu
        inputEl.style.display = 'none';
        
        // Zmień tekst przycisków
        okBtn.textContent = 'Tak';
        cancelBtn.textContent = 'Nie';

        overlay.classList.remove('hidden');

        const closePrompt = (value) => {
            overlay.classList.add('hidden');
            okBtn.onclick = null;
            cancelBtn.onclick = null;
            document.onkeydown = null;
            
            // Przywróć domyślne ustawienia
            inputEl.style.display = 'block';
            okBtn.textContent = 'OK';
            cancelBtn.textContent = 'Anuluj';
            
            resolve(value);
        };

        okBtn.onclick = () => closePrompt(true);
        cancelBtn.onclick = () => closePrompt(false);
        document.onkeydown = (e) => {
            if (e.key === 'Enter') {
                closePrompt(true);
            } else if (e.key === 'Escape') {
                closePrompt(false);
            }
        };
    });
}

function showCustomPrompt(question, defaultValue = '') {
    return new Promise((resolve) => {
        const overlay = document.getElementById('custom-prompt-overlay');
        const promptEl = document.getElementById('custom-prompt');
        const questionEl = document.getElementById('prompt-question');
        const inputEl = document.getElementById('prompt-input');
        const okBtn = document.getElementById('prompt-ok-btn');
        const cancelBtn = document.getElementById('prompt-cancel-btn');

        // Upewnij się, że przyciski mają domyślne etykiety
        okBtn.textContent = 'OK';
        cancelBtn.textContent = 'Anuluj';

        questionEl.textContent = question;
        inputEl.value = defaultValue;
        inputEl.style.display = 'block';
        overlay.classList.remove('hidden');
        inputEl.focus();
        inputEl.select();

        const closePrompt = (value) => {
            overlay.classList.add('hidden');
            okBtn.onclick = null;
            cancelBtn.onclick = null;
            inputEl.onkeydown = null;
            resolve(value);
        };

        okBtn.onclick = () => closePrompt(inputEl.value);
        cancelBtn.onclick = () => closePrompt(null);
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') {
                closePrompt(inputEl.value);
            } else if (e.key === 'Escape') {
                closePrompt(null);
            }
        };
    });
}

// Eksportuj funkcje aby były dostępne globalnie
window.showConfirmation = showConfirmation;
window.showCustomPrompt = showCustomPrompt;