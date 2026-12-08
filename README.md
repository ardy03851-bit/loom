# Loom

A small studio for building and teaching your own AI models, entirely in the browser. Nothing is sent to a server, there is no API key, and there is no account. Everything — training included — runs on the device you open it on, which makes it work well on an iPad and cost nothing to run.

Open `index.html` (or the GitHub Pages URL) and start.

## What you can make

Two kinds of model, both trained from scratch on this device:

- **Chat model** — you write question-and-answer pairs. It learns to match questions by meaning and reply with the answer you taught it.
- **Text model** — you paste writing you like. It learns the character-level rhythm of that writing and continues from any prompt you give it.

Both train in seconds to a couple of minutes depending on the effort you choose, and both can be tested in the built-in chat, restyled, and downloaded.

## How the training actually works

There is no pretrained model hidden underneath and no calls out to anyone's API.

**Chat models** use two small encoders (a bag-of-words embedding layer feeding a 64-unit hidden layer for the question, and a separate one for the answer). Training is contrastive: each pair's question vector is pulled towards its own answer vector and pushed away from every other answer in the batch, using a softmax over cosine similarity. Manual backpropagation with Adam, implemented in `engine/chat.js`. At reply time the question is encoded, scored against every taught answer, and blended with a character-trigram TF-IDF score so that unseen phrasings ("hey" when you taught "hello") still land. If the best score is below a threshold, the model says it is not sure rather than inventing something.

**Text models** are character-level language models: embedding → hidden layer → softmax over the characters in your corpus. Trained with cross-entropy on sliding windows, also with manual backprop and Adam (`engine/lm.js`). Sampling uses temperature and top-k so the output stays in the style of your writing instead of collapsing into the single most likely character.

Typical size: about 105,000 parameters, which is roughly 400 KB of weights. That is small on purpose — it trains on an iPad in under a minute and it is honest about being small: a chat model knows the answers you wrote, and a text model writes in your style but does not know facts.

## How to teach it well

Short version: the quality of the model is the quality of your examples.

1. **Write pairs the way you actually speak.** Not "What is your name?" but "what's your name?", "who are you?", "tell me who you are". The trigram layer helps, but several phrasings of the same question teach it far better than one.
2. **Aim for 15–30 pairs before judging it.** With five pairs it can only recognise five questions. Around twenty is where it starts to feel like it understands.
3. **Keep the voice consistent.** If some answers are formal and some are jokey, the model's answers will feel random. Decide who it is first, then write every answer in that voice.
4. **Answers should be short.** One or two sentences. Long answers get diluted by the averaging, and short ones come back crisp.
5. **Cover the awkward cases.** Add pairs for "hello", "thanks", "bye", and for the things people ask when they are testing it ("are you real?", "what can you do?").
6. **Do not contradict yourself.** Two pairs with the same question and different answers teach it nothing; it will pick one at random.
7. **Retrain after editing, and use Standard effort** (300 steps quick, 900 standard, 2400 thorough for chat; 600 / 1600 / 2600 for text). Watch the loss line drop. If it flattens high, your examples are fighting each other.
8. **Test in the chat tab, not by hoping.** Ask it things you did not write, then add the misses as new pairs and retrain. That loop is the whole craft.

For text models: 800 to 3,000 characters of one author's prose is the sweet spot. Mixing two very different writers produces mush. About 1,600 steps on Standard is where short samples stay coherent; more than that and a small corpus starts to be memorised verbatim.

## Appearance

The Style tab controls the whole app: four palettes (Sea glass, Clay, Moss, Ink), glass blur, corner radius, text size and whether the background drifts. Settings are stored per device in IndexedDB, so they survive a reload and work offline.

## Downloading a model

The Export tab gives you a `.zip` containing:

- `model.json` — the full model: config, base64 float32 weights, your examples, corpus, training metadata. This is the file that matters.
- `player.html` — a single self-contained page with the model and its inference code baked in. Double-click it on any computer and chat with the model offline, no install, no internet.
- `README.md` — a model card describing what it is and what it was trained on.

`model.json` can be imported back into Loom on any device, which is also how you move a model between an iPad and a laptop.

## Running it yourself

Static files only; no build step.

```bash
git clone <this repo>
cd <repo>
python3 -m http.server 8000
# open http://localhost:8000
```

For a phone or iPad on the same network, use the computer's LAN address instead of localhost.

To publish on GitHub Pages: push the repository, then Settings → Pages → Source: Deploy from a branch → `main` → `/ (root)`. The site appears at `https://<user>.github.io/<repo>/`. Everything is relative-path and works from a subfolder. A service worker caches the shell so it keeps working offline after the first visit; add it to the iPad home screen for a full-screen app.

## Limits, honestly

- The chat model retrieves and rephrases taught answers. It does not reason, and it cannot know anything you did not teach it.
- The text model imitates style. It has no world knowledge and will produce plausible-looking nonsense if pushed.
- Training is CPU-bound JavaScript. A thorough run on a very large corpus will warm the iPad up.
- Everything lives in this browser's storage. Clearing website data deletes your models — export anything you care about.
- No sync, no sharing, no server. That is the trade for it being free and private.
