/* Every word on the screen, both languages. The judges mock what was said, never who said it. */
var PD_TEXT = {
  zh: {
    title: '推销员', intro: '抽到什么卖什么，公司的货大多是垃圾。讲 60 秒，三个评委接着连问三句，最后打分。',
    how: '用键盘上的话筒讲，比打字快。讲出去的话看不见，也不能回头改。',
    ai: '评委由你自己的 AI 来当，你讲的话会发给它的服务商。', noai: '没接 AI：评委按写好的规则追问，分你自己打。也能练。',
    go: '开工', demo: '看一局示范', setup: '接上 AI', best: '最高 {b} 分 · 上次 {l} 分',
    today: '今天卖这个', good: '好在：', bad: '坏在：', start: '开讲', auto: '{n} 秒后自动开讲',
    tapTalk: '点这里，再点键盘上的话筒', tapAnswer: '点这里回答', listening: '在听', heard: '听到 {n} 字', done: '讲完了', doneA: '答完了', keep: '这一局还没打完',
    time: '时间到', judge: { inv: '毒舌投资人', buy: '抠门采购', aun: '较真大妈', all: '三个人' }, short: { inv: '投资人', buy: '采购', aun: '大妈', all: '三人' },
    you: '你说「{q}」。', wait: { inv: '投资人在翻你刚才的话', buy: '采购在按计算器', all: '三个人在交头接耳' },
    dim: { open: '开头', value: '好处', flaw: '短板', reply: '应答' }, none: '没判出来', noquote: '没有这样的话',
    rank: ['保安过来了，请你收好样品。', '名片收下了，东西没人记得。', '卖出去一件，买的是你表哥。', '三个人都掏了钱，有两个在后悔。', '老板问你，明天能不能去卖空气。'],
    score: '{n} 分', scoreSub: '四项，每项 0 到 4 格', fixT: '最该改的一句', from: '你说：', to: '改成：', again: '改完再讲 30 秒', next: '换一件', home: '回首页',
    againT: '同一件货，30 秒，只看「{d}」', same: '没动', up: '涨了', down: '还不如刚才', cost: '这一局：{c} 次 AI，{t} token', costNo: '这一局没用 AI',
    fail: 'AI 没判成：{w}', failBits: '有的项 AI 没说清楚，不算分。', retry: '再判一次', self: '自己打分',
    why: { nokey: '还没接 AI 线路', off: '这个 app 的 AI 关着', over: '今天的额度用完了', denied: '没有得到允许', offline: '网络断了', timeout: '等太久了', rate: '对方说太忙', invalid: '回答的格式不对', key: 'key 不对', credit: '余额不够', other: '线路出错了' },
    selfT: '自己打分', selfHint: '老实点，没人看见。', selfSum: '自评 {n} 分',
    selfQ: { open: '你开头说的是这句。里面有一个具体的人，或者一件具体的麻烦吗？', value: '全程有没有说清楚：谁、在什么时候、用它得了什么好？', flaw: '它的短板你提了吗？「{b}」', reply: '三个问题，你第一句就答了吗？' },
    selfA: { open: ['没有', '沾点边', '有'], value: ['没有', '说得很虚', '说清了'], flaw: ['没提', '滑过去了', '认了'], reply: ['没有', '绕了一圈', '都是'] },
    tip: { open: '别从自己开始。第一句就说一个人碰上的一件麻烦事。', value: '挑一个人，说一个时刻，再把价钱算给他听。', flaw: '先把短板自己说出来，再说谁根本不在乎它。', reply: '听到问题先回一句是或不是，再解释。' },
    said: '你讲的', nothing: '（没出声）', used: '用了 {s} 秒，{n} 字', qa: '问答', demoNote: '这是写好的示范，不是 AI 判的。',
    mic: '试话筒', micLine: '我们公司的东西，件件都值这个价。', micHow: '点上面的框，再点键盘上的话筒，把这句念一遍。打字也行。', micAgain: '再念一遍',
    micGood: '听对了，可以开工。', micSome: '听歪了一些。拿近一点，或者换个安静的地方。', micBad: '基本没听对。换个地方再念一遍，不行就打字。',
    mis: '我没这么说', thin: '讲了 {s} 秒，只听到 {n} 字。', thinHow: '要是你一直在讲，那是话筒没听清，这一段不算。', thinAgain: '重讲一遍', thinGo: '没词了，接着问',
    off: '话筒听错太多，这局不算', offDone: '这局没有记分'
  },
  en: {
    title: 'Sell It', intro: 'You sell whatever you draw, and the company mostly makes junk. Talk for 60 seconds, take three questions, get marked.',
    how: 'Use the microphone on your keyboard; it beats typing. Your words stay hidden, and there is no going back to fix them.',
    ai: 'Your own AI plays the judges. What you say is sent to its provider.', noai: 'No AI connected: the judges ask by written rules and you mark yourself. Still good practice.',
    go: 'Clock in', demo: 'See an example', setup: 'Connect AI', best: 'Best {b} · last {l}',
    today: "Today's product", good: 'Good: ', bad: 'Bad: ', start: 'Start talking', auto: 'Starts by itself in {n}',
    tapTalk: 'Tap here, then the microphone key', tapAnswer: 'Tap here to answer', listening: 'Listening', heard: '{n} words heard', done: "I'm done", doneA: "That's my answer", keep: 'This round is not over',
    time: 'Time', judge: { inv: 'The Investor', buy: 'The Buyer', aun: 'The Stickler', all: 'All three' }, short: { inv: 'Investor', buy: 'Buyer', aun: 'Stickler', all: 'All three' },
    you: 'You said "{q}". ', wait: { inv: 'The Investor goes over your words', buy: 'The Buyer taps a calculator', all: 'The three put their heads together' },
    dim: { open: 'Opening', value: 'Value', flaw: 'Flaw', reply: 'Answers' }, none: 'not judged', noquote: 'no such words',
    rank: ['Security is here. Please pack up your samples.', 'They kept your card. Nobody remembers the product.', 'One sold. Your cousin bought it.', 'All three paid. Two regret it.', 'The boss asks if you could sell air tomorrow.'],
    score: '{n} points', scoreSub: 'Four lines, 0 to 4 each', fixT: 'The line most worth fixing', from: 'You: ', to: 'Better: ', again: 'Try again, 30 seconds', next: 'Next product', home: 'Title',
    againT: 'Same product, 30 seconds, only "{d}" counts', same: 'No change', up: 'Up', down: 'Worse than before', cost: 'This round: {c} AI calls, {t} tokens', costNo: 'No AI used this round',
    fail: 'The AI did not mark it: {w}', failBits: 'The AI was unclear on some lines; they do not count.', retry: 'Mark it again', self: 'Mark it myself',
    why: { nokey: 'no AI line yet', off: 'AI is off for this app', over: "today's budget is spent", denied: 'not allowed', offline: 'no network', timeout: 'it took too long', rate: 'the provider is busy', invalid: 'the answer had the wrong shape', key: 'the key is wrong', credit: 'out of credit', other: 'the line failed' },
    selfT: 'Mark yourself', selfHint: 'Be honest. Nobody is watching.', selfSum: '{n} by your own count',
    selfQ: { open: 'This is how you began. Is there one real person in it, or one real trouble?', value: 'Did you ever say who gains what from it, and when?', flaw: 'Did you mention the flaw? "{b}"', reply: 'Three questions: did your first sentence answer each?' },
    selfA: { open: ['No', 'Sort of', 'Yes'], value: ['No', 'Vaguely', 'Clearly'], flaw: ['No', 'Slid past', 'Owned it'], reply: ['No', 'After a detour', 'Every time'] },
    tip: { open: "Don't start with yourself. Open on one person and the trouble they are in.", value: 'Pick one person, one moment, then do the sum on the price for them.', flaw: 'Say the flaw yourself first, then say who would never mind it.', reply: 'Answer yes or no first. Explain after.' },
    said: 'What you said', nothing: '(silence)', used: '{s} seconds, {n} words', qa: 'Questions', demoNote: 'A written example, not marked by an AI.',
    mic: 'Test the microphone', micLine: 'Everything our company makes is worth the price.', micHow: 'Tap the box, then the microphone key, and read this line out. Typing works too.', micAgain: 'Read it again',
    micGood: 'Heard you right. You can clock in.', micSome: 'Some of it came out wrong. Hold the phone closer, or find a quieter spot.', micBad: 'Almost nothing came through. Try another spot, or type instead.',
    mis: 'I never said that', thin: '{s} seconds of talking, {n} words heard.', thinHow: 'If you were talking all along, the phone missed it, and this part does not count.', thinAgain: 'Say it again', thinGo: 'I ran dry. Go on',
    off: 'The phone misheard too much. Drop this round', offDone: 'This round is not on the record'
  }
};
/* one round written by hand: what a middling pitch gets, and why */
var PD_DEMO = {
  zh: { item: 'sock', sec: 41, pitch: '大家好，今天给大家介绍一款高科技防水袜。它采用特殊材料，外面的水一滴都进不来，下雨天穿特别方便。而且它是单只卖的，丢了一只不用买一双，非常划算。只要一百九十九。',
    qa: [{ who: 'aun', q: '', ask: '我脚汗大，穿一天倒出来半杯，你管这叫防水？', a: '这个，汗的话，可以多带一只换着穿。' }, { who: 'inv', q: '高科技防水袜', ask: '高在哪一步？塑料袋也不进水。', a: '塑料袋走路会响，这个不会响。' }, { who: 'buy', q: '可以多带一只换着穿', ask: '那就是一天三百九十八。你给我算算，跟划算差多远？', a: '贵是贵一点，但是脚是自己的。' }],
    v: { open: { lv: 0, q: '大家好，今天给大家介绍', say: '前十个字，我已经看了两次手机。' }, value: { lv: 2, q: '丢了一只不用买一双', say: '这句我听进去了。可谁老丢袜子？你没说。' }, flaw: { lv: 1, q: '', say: '一天半杯汗，你一个字没提，还得我来问。' }, reply: { lv: 3, q: '塑料袋走路会响，这个不会响', say: '这句答得快，也是全场唯一一句人话。' },
      fix: { q: '大家好，今天给大家介绍一款高科技防水袜', to: '你有没有踩过一脚水，然后湿着袜子开了一上午会？' } } },
  en: { item: 'sock', sec: 38, pitch: 'Hi everyone, today I would like to introduce our high-tech waterproof sock. It uses a special material so not a drop gets in, which is very convenient on rainy days. And we sell them one at a time, so if you lose one you do not need a new pair. Only a hundred and ninety-nine dollars.',
    qa: [{ who: 'aun', q: '', ask: 'My feet sweat. I pour out half a cup by evening and you call that waterproof?', a: 'Well, for sweat, you could carry a spare and change.' }, { who: 'inv', q: 'high-tech waterproof sock', ask: 'Which step is the high tech? A plastic bag keeps water out too.', a: 'A plastic bag crackles when you walk. This does not.' }, { who: 'buy', q: 'carry a spare and change', ask: 'So that is $398 a day. Is that the bargain?', a: 'It is a bit dear, but they are your own feet.' }],
    v: { open: { lv: 0, q: 'Hi everyone, today I would like to introduce', say: 'I had checked my phone twice before the first noun.' }, value: { lv: 2, q: 'if you lose one you do not need a new pair', say: 'That one landed. But who keeps losing socks? You never said.' }, flaw: { lv: 1, q: '', say: 'Half a cup of sweat a day and not one word until I asked.' }, reply: { lv: 3, q: 'A plastic bag crackles when you walk. This does not', say: 'Quick, and the only human sentence of the day.' },
      fix: { q: 'today I would like to introduce our high-tech waterproof sock', to: 'Ever stepped in a puddle and sat through a whole morning of meetings in a wet sock?' } } }
};
