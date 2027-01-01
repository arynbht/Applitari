// Fills in what the person has already answered, reports the rest, and never presses Submit.
(() => {
  const { key, isPrivate, isUnsure, details, detail } = globalThis.applitariQuestions;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const words = (element) => element?.innerText?.trim() || element?.textContent?.trim() || "";
  const shown = (element) => element.offsetParent !== null || element.type === "file";
  const named = (element, attribute) =>
    (element.getAttribute(attribute) ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => words(document.getElementById(id)))
      .join(" ");

  /** A label's own words. One wrapped around its control would count the control's options too. */
  function labelWords(label) {
    const copy = label.cloneNode(true);
    for (const control of copy.querySelectorAll("input, select, textarea, button")) control.remove();
    return copy.textContent
      .replace(/\s+/g, " ")
      .replace(/(?<=[*✱:?] ?)required$/i, "")
      .trim();
  }

  const label = (element) =>
    named(element, "aria-labelledby") ||
    [...(element.labels ?? [])].map(labelWords).join(" ") ||
    element.getAttribute("aria-label") ||
    element.placeholder ||
    element.name ||
    "";

  /** Sets a value the way typing does, so a page built with React notices. */
  function type(element, value) {
    const kinds = { TEXTAREA: HTMLTextAreaElement, SELECT: HTMLSelectElement };
    const kind = kinds[element.tagName] ?? HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, "value").set.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function typeAndLeave(element, value) {
    element.focus();
    type(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.blur();
  }

  /** The option that says the answer: the same words, or a longer option that starts with them. */
  function pick(options, answer) {
    const wanted = key(answer);
    const says = (option) => key(option.text || words(option));
    return options.find((o) => says(o) === wanted) ?? options.find((o) => says(o).startsWith(`${wanted} `));
  }

  /** A box that opens a list as you type. */
  async function choose(element, answer) {
    element.focus();
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    type(element, answer);
    for (let tries = 0; tries < 20; tries++) {
      await wait(50);
      const list = document.getElementById(element.getAttribute("aria-controls") ?? "");
      const option = list && pick([...list.querySelectorAll("[role=option]")], answer);
      if (option) {
        for (const event of ["mousedown", "mouseup", "click"])
          option.dispatchEvent(new MouseEvent(event, { bubbles: true }));
        return true;
      }
    }
    type(element, "");
    element.blur();
    return false;
  }

  const FILE_TYPES = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };

  function attach(element, file) {
    const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
    const files = new DataTransfer();
    files.items.add(new File([bytes], file.name, { type: FILE_TYPES[file.name.split(".").pop()] }));
    element.files = files.files;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const NOT_ASKED = /^(hidden|submit|button|image|reset|search)$/;

  function kindOf(element) {
    if (element.type === "file" || element.type === "checkbox") return element.type;
    if (element.tagName === "SELECT") return "select";
    return element.getAttribute("role") === "combobox" ? "list" : "text";
  }

  const groupQuestion = (box, fallback) =>
    words(box?.querySelector("legend")) ||
    (box && (named(box, "aria-labelledby") || box.getAttribute("aria-label"))) ||
    fallback;

  /** Yes and No shown as two buttons: the question is the nearest label above them. */
  function yesNoButtons() {
    const pairs = [];
    for (const yes of document.querySelectorAll("button[type=button]")) {
      const both = [...(yes.parentElement?.querySelectorAll(":scope > button") ?? [])];
      if (both[0] !== yes || both.map((b) => key(words(b))).join() !== "yes,no" || !shown(yes)) continue;
      const box = yes.parentElement.closest("fieldset, [role=group], :has(> label)");
      const question = groupQuestion(box, words(box?.querySelector("label")));
      if (question) pairs.push({ question, kind: "choice", choices: both, required: true });
    }
    return pairs;
  }

  function questions() {
    const found = [];
    const groups = new Map();
    for (const element of document.querySelectorAll("input, select, textarea")) {
      if (!shown(element) || element.disabled || NOT_ASKED.test(element.type)) continue;
      const required = element.required || element.getAttribute("aria-required") === "true";
      const starred = (question) => required || /[*✱]/.test(question);
      if (element.type === "radio") {
        let group = groups.get(element.name);
        if (!group) {
          const question = groupQuestion(element.closest("fieldset, [role=radiogroup]"), element.name);
          group = { question, kind: "choice", choices: [], required: starred(question) };
          groups.set(element.name, group);
          found.push(group);
        }
        group.choices.push(element);
        continue;
      }
      const question = label(element);
      found.push({ question, kind: kindOf(element), element, required: starred(question) });
    }
    return [...found, ...yesNoButtons()];
  }

  const choiceWords = (choice) => (choice.tagName === "BUTTON" ? words(choice) : label(choice));

  const fillIn = {
    text(item, answer) {
      typeAndLeave(item.element, answer);
      return true;
    },
    select(item, answer) {
      const option = pick([...item.element.options], answer);
      if (option) typeAndLeave(item.element, option.value);
      return Boolean(option);
    },
    list: (item, answer) => choose(item.element, answer),
    choice(item, answer) {
      const choice = item.choices.find((c) => key(choiceWords(c)) === key(answer));
      choice?.click();
      return Boolean(choice);
    },
  };

  const optionsOf = (item) =>
    item.kind === "select"
      ? [...item.element.options].filter((o) => o.value).map((o) => o.text)
      : item.choices?.map(choiceWords);

  /** Which file a box is for. Its label says so better than its name does. */
  function fileFor({ question, element }, { file, letter }) {
    for (const says of [question, `${element.name} ${element.id}`]) {
      if (/resume|résumé|\bcv\b/i.test(says)) return file;
      if (/cover.?letter/i.test(says)) return letter?.file;
    }
    return undefined;
  }

  const LETTER_BOX =
    /^((your|a|add|attach|enter|include|paste|write) )*cover ?letter( (text|here|(or|and) (any|other|additional).*))?$/;

  /** A box of several lines for the letter itself, not a question that only mentions one. */
  const wantsLetter = ({ question, element }) => element?.tagName === "TEXTAREA" && LETTER_BOX.test(key(question));

  function upload(item, title, file) {
    if (!file) return { left: title };
    attach(item.element, file);
    return { filled: { question: title, answer: file.name } };
  }

  function writeLetter({ element }, title, { text }) {
    const fits = element.maxLength < 0 || text.length <= element.maxLength;
    if (!fits || (element.value && element.value !== text)) return { left: title };
    typeAndLeave(element, text);
    return { filled: { question: title, answer: "The letter you approved" } };
  }

  /** Filled in, new, or left to the person. An optional question with no answer is none of them. */
  async function handle(item, { mine, answers, company, file, letter }) {
    const title = item.question.replace(/\s*[*✱]\s*/g, "").trim();
    if (item.kind === "file") return upload(item, title, fileFor(item, { file, letter }));
    if (letter && wantsLetter(item)) return writeLetter(item, title, letter);
    if (item.kind === "checkbox" || isPrivate(item.question)) return { left: title };
    const answer = answers[key(title)] || mine[detail(title)];
    if (item.kind === "text" && item.element.value && item.element.value !== answer) return { left: title };
    if (answer && (await fillIn[item.kind](item, answer))) return { filled: { question: title, answer } };
    if (!item.required && !answer) return {};
    return { asked: { question: title, options: optionsOf(item), unsure: isUnsure(title, company) } };
  }

  async function fill({ person, answers, company, file, letter }) {
    const result = { filled: [], asked: [], left: [] };
    const known = { mine: details(person), answers, company, file, letter };
    for (const item of questions())
      for (const [where, what] of Object.entries(await handle(item, known))) result[where].push(what);
    return result;
  }

  // A page can hold several frames. Only one with an application form in it answers.
  const hasForm = () =>
    questions().some((q) => q.kind === "file" || ["email", "name", "first"].includes(detail(q.question)));

  chrome.runtime.onMessage.addListener((message, _from, reply) => {
    if (!hasForm()) return false;
    if (message.type === "where") reply({ url: location.href });
    if (message.type !== "fill") return false;
    fill(message).then(reply, (error) => reply({ problem: String(error) }));
    return true;
  });
})();
