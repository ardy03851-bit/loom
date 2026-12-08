/* The teaching guide, in plain words. Opens as a sheet from anywhere. */

import { h, sheet } from './dom.js';

function block(title, ...kids) {
  return h('section', { style: { marginBottom: '22px' } }, h('h3', { style: { marginBottom: '8px' } }, title), ...kids);
}

function p(text, cls = '') {
  return h('p', { class: cls }, text);
}

function list(items) {
  return h('ul', { style: { margin: '8px 0 0', paddingLeft: '18px', fontSize: '0.92rem', lineHeight: '1.6' } },
    ...items.map((t) => h('li', { style: { marginBottom: '6px' } }, t)));
}

function exampleBox(pairs) {
  return h('div', { class: 'quiet', style: { padding: '12px 14px', marginTop: '10px', fontSize: '0.88rem' } },
    ...pairs.map(([a, b], i) =>
      h('div', { style: { marginBottom: i === pairs.length - 1 ? '0' : '10px' } },
        h('div', { style: { opacity: 0.65 } }, 'you: ' + a),
        h('div', {}, 'model: ' + b)
      )
    )
  );
}

const CHAT_CONTENT = (root) => {
  root.append(
    block('The loop',
      p('Teaching is four steps, repeated. Write examples, train, talk to it, fix what it gets wrong.'),
      h('ol', { class: 'steps-list', style: { marginTop: '12px' } },
        h('li', {}, h('strong', {}, 'Write pairs. '), 'What someone says, and what it should say back.'),
        h('li', {}, h('strong', {}, 'Train. '), 'The weights adjust to bring each question near its answer. Takes seconds.'),
        h('li', {}, h('strong', {}, 'Test it. '), 'Ask in the Chat tab, using words you did not use in the examples.'),
        h('li', {}, h('strong', {}, 'Patch the gaps. '), 'Bad answer? Add a pair for that case, or rephrase the ones it ignored. Train again.')
      )
    ),
    block('What makes an example good',
      p('The model only knows what your examples imply. Three rules do most of the work.', 'small muted'),
      list([
        h('span', {}, h('strong', {}, 'Write like you talk. '), 'Lowercase, typos, shorthand — whatever you would actually type. If you teach it formal sentences and then type "wyd", it has never seen that.'),
        h('span', {}, h('strong', {}, 'One idea per pair. '), 'A pair that tries to cover three topics teaches none of them.'),
        h('span', {}, h('strong', {}, 'Same voice every time. '), 'If half your answers are warm and half are blunt, the model learns a muddle. Pick a voice and keep it.'),
      ])
    ),
    block('Cover the phrasings',
      p('This is the single biggest lever. The same intent should appear several ways, because people rarely repeat themselves word for word.'),
      exampleBox([
        ['hello', 'Hey. What are you working on?'],
        ['hi', 'Hey. What are you working on?'],
        ['morning', 'Morning. What is first today?'],
        ['hey there', 'Hey. How is it going?'],
      ]),
      p('Change the words, keep the answer consistent. The model learns that these all point at the same place.', 'small muted')
    ),
    block('Teach the edges',
      p('Decide what happens when it does not know. Add pairs for the awkward cases, or it will answer confidently and wrongly.'),
      exampleBox([
        ['what is the weather', 'I cannot see outside. You will have to tell me.'],
        ['what is the score', 'I have no way of knowing that.'],
      ])
    ),
    block('When an answer is wrong',
      h('div', { class: 'small' }, 
        h('p', {}, '1. Find the pair whose answer it grabbed instead. That pair is probably too broad.'),
        h('p', {}, '2. Make it more specific, or delete it and split it into two.'),
        h('p', {}, '3. Add a pair using the exact wording that failed.'),
        h('p', { style: { marginBottom: 0 } }, '4. Train again. A single well-placed pair often fixes a whole class of mistakes.')
      )
    ),
    block('What it cannot do',
      p('It is a small model living in one browser tab. Be clear-eyed about this:', 'small muted'),
      list([
        'It has no world knowledge beyond your examples. Ask about yesterday\'s news and it will have nothing.',
        'It cannot do arithmetic, dates, or counting unless you taught it the answers.',
        'It will not invent new facts. Every answer comes from something you wrote.',
        'Around 10–30 examples it feels like a narrow assistant. Around 150 it starts to feel like something. Same for every model ever made: the data is the ceiling.'
      ]),
      p('That is the trade for something you own, that runs offline, and that costs nothing.')
    )
  );
};

const TEXT_CONTENT = (root) => {
  root.append(
    block('What this model does',
      p('It learns character by character from a body of writing, then continues whatever you start. Different to the chat model: no questions, no answers, just style.')
    ),
    block('Feeding it',
      list([
        h('span', {}, h('strong', {}, 'Length matters most. '), 'Under about 2,000 characters it mostly memorises your text and repeats it. Past 20,000 it starts to blend and improvise.'),
        h('span', {}, h('strong', {}, 'Consistency beats variety. '), 'One author, one register. Mixing a novel with a shopping list gives you a shopping-list novel.'),
        h('span', {}, h('strong', {}, 'Clean it first. '), 'Remove page numbers, headers, and table-of-contents junk. It will happily learn those as style.')
      ])
    ),
    block('Getting good output',
      list([
        'Start the prompt mid-sentence. "The rain had" gives it more to work with than "Write a story".',
        'Lower temperature is steadier and more on-style. Higher wanders, which is sometimes what you want.',
        'Train longer (Thorough) before judging quality. At Quick, most models are still mush.',
        'If it repeats one phrase forever, it has over-memorised a short corpus. Add more text.'
      ])
    ),
    block('Honest limits',
      p('A model this size writes plausible-sounding sentences, not meaning. It will produce beautiful clauses that do not add up. Treat it as a texture generator, not an author.')
    )
  );
};

const FILES_CONTENT = (root) => {
  root.append(
    block('What you get',
      p('Export gives you a zip with three things, all yours.'),
      list([
        h('span', {}, h('strong', {}, 'model.json '), '— the whole model: architecture, weights, and training data.'),
        h('span', {}, h('strong', {}, 'player.html '), '— one file, self-contained. Double-click it on a laptop or open it in Files on the iPad and the model runs, offline, forever.'),
        h('span', {}, h('strong', {}, 'README.md '), '— a short model card describing what it is and what it learned.')
      ])
    ),
    block('Why a player file',
      p('A model is only real if it runs somewhere else. player.html contains the same forward pass the app uses, inlined, so nothing is needed except a browser. No installs, no Python, no account.')
    ),
    block('Keeping it safe',
      p('Save the zip to Files, Dropbox, iCloud, wherever. Re-import it later with the Import button on the home screen and the model comes back exactly as it was, ready to keep training.')
    ),
    block('Honesty about size',
      p('These are small models — tens of thousands of parameters, not billions. They are genuinely useful for narrow jobs: a house assistant, a writing voice, a tone-matched reply bot. They are not ChatGPT and no download will make them so.')
    )
  );
};

export function openGuide(tab = 'teach') {
  const s = sheet({
    title: 'Teaching guide',
    build: (root, close) => {
      if (tab === 'teach') CHAT_CONTENT(root);
      else if (tab === 'text') TEXT_CONTENT(root);
      else FILES_CONTENT(root);
      root.append(
        h('div', { class: 'divider' }),
        h('p', { class: 'tiny muted' }, 'Everything here runs on your device. No accounts, no keys, no server.')
      );
    },
  });
  return s;
}
