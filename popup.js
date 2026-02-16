document.addEventListener("DOMContentLoaded", () => {

    const result = document.getElementById('result');
    const summarizeBtn = document.getElementById('summarize-button');
    const copyBtn = document.getElementById('copy-button');
    const clearBtn = document.getElementById('clear-button');
    // ================= SUMMARIZE =================
    summarizeBtn.addEventListener('click', async () => {

        const summaryType = document.getElementById('summary-type').value;

        result.innerHTML = '<div class="loader"></div>';

        chrome.storage.sync.get(['geminiApiKey'], async ({ geminiApiKey }) => {

            if (!geminiApiKey) {
                result.textContent = 'No API key found. Please set it in options.';
                return;
            }

            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

            try {

                // inject content script if needed
                await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: ['content.js']
                });

                chrome.tabs.sendMessage(tab.id, { type: 'GET_ARTICLE_TEXT' }, async (response) => {

                    if (chrome.runtime.lastError || !response) {
                        result.textContent = 'Could not read page content.';
                        return;
                    }

                    const text = response.text;

                    if (!text) {
                        result.textContent = 'No article text found.';
                        return;
                    }

                    try {
                        const summary = await getAISummary(text, summaryType, geminiApiKey);
                        result.textContent = summary;
                    } catch (error) {
                        result.textContent = 'Error: ' + error.message;
                    }

                });

            } catch (err) {
                result.textContent = 'Cannot access this page.';
            }

        });

    });
    // ================= COPY =================
    copyBtn.addEventListener("click", async () => {

        const text = result.textContent;

        if (!text || text === "Select a type and click Summarize") {
            alert("Nothing to copy.");
            return;
        }

        try {
            await navigator.clipboard.writeText(text);
            alert("Copied to clipboard!");
        } catch (err) {
            alert("Copy failed.");
        }

    });


    // ================= CLEAR =================

    clearBtn.addEventListener("click", () => {
        result.textContent = "Select a type and click Summarize";
    });

});



async function getAISummary(rawText, summaryType, apiKey) {

    const max = 12000;
    const text = rawText.length > max ? rawText.slice(0, max) : rawText;

    const promptMap = {
        brief: `Summarize this article briefly:\n\n${text}`,
        detailed: `Provide a detailed summary of this article:\n\n${text}`,
        bullets: `Summarize using bullet points:\n\n${text}`,
    };

    const prompt = promptMap[summaryType] || promptMap.brief;

    const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: "llama-3.1-8b-instant",
                messages: [
                    {
                        role: "user",
                        content: prompt
                    }
                ]
            })
        }
    );

    const data = await response.json();

    console.log("Groq response:", data);

    if (!response.ok) {
        throw new Error(data.error?.message || "API error");
    }

    return data.choices?.[0]?.message?.content || "No summary generated.";
}

