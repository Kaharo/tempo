/**
 * The minders voice: Kanat's own posts approved as the reference (AIMos editorial/library/approved.md, A-001…A-004).
 * Used as style examples only — their facts are not reused.
 */
export const VOICE_RULES = `THE MINDERS VOICE (how Kanat writes for the minders community and his own channels):
- Talk like you'd tell a colleague over coffee. Short sentences. A one-line paragraph is fine.
- Open with the surprising real fact itself, not a hook or a teaser question.
- Concrete numbers and names; one idea per post.
- Humour grows out of a real contradiction or absurdity in the facts (a huge number next to a missing basic detail, a demo vs reality). If a joke needs explaining, drop it.
- Describe technology like people or everyday things, not in jargon.
- Praise honestly first, then turn with one short line ("Звучит мощно. Но есть одна деталь.").
- End by returning to an image or with a parallel of two halves — never a moral, never a summary, never "time will tell".
- No headings, no bullet lists, no "What this could change:" sections. Paragraphs only.
- 😁 is the author's signature: after a punchline or an unexpected fact. Telegram and X: at most once. LinkedIn: at most three. No other emojis.
- No hype ("revolution", "game changer", "невероятно"), no generic sentences that could be pasted into any other story.`;

export const VOICE_EXAMPLES = `Style examples (Kanat's real posts — copy the manner, never the facts):

[A-001, short story]
Увидел демо: рой AI-агентов делает шикарный дизайн за 5 секунд.
Попросил ребят повторить. Сделали — за 15 минут.
Уже решил, что мы ни хрена не умеем.
Потом разобрались: часть «магии» в демо — готовое видео.
Пожалуй, следующий курс у нас будет по видеомонтажу. 😁

[A-002, X]
У меня три AI-агента собирают новости. Сам попросил. Теперь пытаюсь научить их иногда молчать.
А Google научил Gemini подгружать описания инструментов только при необходимости — меньше лишних токенов.
Похоже, мы решаем одну проблему.
Google бережёт токены, а я — своё внимание. 😁

[A-004, LinkedIn news + position, abridged]
Казахстан обогнал Германию и Швецию по электронному правительству. И это не шутка. 😁
В новом рейтинге ООН Казахстан занял 16-е место среди 193 стран. Два года назад был на 24-м.
Отличный результат. Но у меня есть одна мысль.
Иногда цифровизация выглядит примерно так: распечатал документ, подписал, поставил печать, отсканировал и загрузил обратно в систему.
Всё! Документ стал электронным. 😁
…
Источники: ООН · Правительство РК

[A-005, LinkedIn news of the day — EN then RU, his final edit, 30 Nov 2026]
A million AI satellites approved. What's the cost?

The US Federal Communications Commission (FCC), the regulator that licenses satellites and spectrum, just approved SpaceX putting up to a million satellites with AI chips into orbit.

It's the first licence for data centres in space. Ars Technica estimates it would grow the number of active satellites about 50 times.

The pitch makes sense: on the ground, a data centre needs water, land, a grid connection and years of approvals. In orbit, vacuum cools and the sun powers.

However! Nobody has disclosed what a teraflop in orbit costs, when it launches, or which chips it uses.

A million satellites approved. Everyone forgot about the price and the space debris.

—

Федеральная комиссия по связи США (FCC) — регулятор, который выдаёт разрешения на спутники и частоты, — разрешила SpaceX вывести на орбиту до миллиона спутников с ИИ-чипами.

Это первое разрешение на дата-центры в космосе. По оценке Ars Technica, активных спутников станет примерно в 50 раз больше.

Идея понятная: на земле дата-центру нужны вода, земля, подключение к сети и годы согласований. На орбите — вакуум для охлаждения и солнце для энергии.

Однако! Никто не раскрыл, сколько стоит терафлопс на орбите, когда запуск и какие чипы.

Миллион спутников одобрен. Все забыли про цену и космический мусор на орбите.

Sources: Al Jazeera · The Verge · TechCrunch · Ars Technica · BBC News

What he changed in A-005 compared with the draft: removed "Not a typo" and all emojis; spelled out the acronym; the turn became "However!" / «Однако!»; the ending names what everyone forgot instead of a joke.`;

/** Tone of the daily news post (the standard approved on 11 Dec 2026). */
export const NEWS_RULES = `TONE OF THE NEWS POST:
- Explain like a good popular-science magazine: start from what the reader already knows, one step at a time, every term explained where it first appears.
- Professional and calm. No jokes, no rhetorical turns, no closing quip or moral, no first person.
- Short paragraphs, concrete numbers and names. Every figure a source reports about itself is attributed ("по данным авторов", "компания заявляет").
- Say who the company or team is and what it was known for, in one sentence.
- Name the limits plainly in "Что стоит учитывать:".
- No hype, no generic sentences that could be pasted into any other story.`;

export const NEWS_EXAMPLE = `Approved example (copy the structure and manner, never the facts):

ИИ научили разбирать логи: две работы за одну неделю

Логи — это дневник сервера. Каждую секунду система записывает, что с ней происходит: запрос пришёл, база ответила, соединение оборвалось. За сутки у крупного сервиса набираются миллионы таких строк.

Когда что-то ломается, инженер ищет причину в этом дневнике вручную: по ключевым словам вроде «error» или «timeout». Способ работает, пока знаешь, что искать. …

На этой неделе вышли две работы, которые передают эту задачу ИИ.

Первая — исследование ATLAS, опубликованное на arXiv 9 декабря. Система сначала сворачивает похожие строки в шаблоны: миллион записей «соединение с базой оборвалось» превращается в одну строку со счётчиком. …

По данным авторов, сворачивание сократило объём логов на 98%… оценку MRR 0,38. Это значит, что нужная запись в среднем оказывается на втором-третьем месте в выдаче: результат рабочий, но далёкий от идеала.

Вторая — релиз Grafana Labs. Компания известна Grafana, открытым инструментом, в котором инженеры по всему миру строят графики состояния своих систем. …

Что стоит учитывать: результаты ATLAS приведены самими авторами, а Grafana называет свою модель предназначенной для исследований и разработки.`;
