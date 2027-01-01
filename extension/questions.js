// What a form's plain fields ask for. Which questions are the same, which are private and which
// can't be told to be English comes from rules.js.
globalThis.applitariQuestions = (() => {
  const { questionKey: key, isPrivate, isUnsure } = globalThis.applitariRules;

  const DETAILS = [
    ["first", /^(legal |preferred )?(first name|given names?|forenames?)$/],
    ["last", /^(legal )?(last name|family name|surname)$/],
    ["name", /^(your )?(full |legal )?name$/],
    ["email", /^e ?mail( address)?$/],
    ["phone", /^((mobile |cell |tele)?phone( number| no)?|(mobile|telephone|contact) (number|no)|mobile)$/],
    ["place", /^(current )?(location|city|town)( city)?( or (city|town))?$/],
    ["linkedin", /linkedin/],
    ["github", /github/],
    ["website", /website|portfolio/],
  ];

  /** A form's plain fields, from the person's details. "Ana María Ruiz" is Ana, then the rest. */
  function details(person) {
    const [first = "", ...rest] = person.name.trim().split(/\s+/);
    const link = (words) => person.links.find((l) => words.test(`${l.url} ${l.label}`))?.url ?? "";
    return {
      first,
      last: rest.join(" "),
      name: person.name,
      email: person.email,
      phone: person.phone,
      place: person.place,
      linkedin: link(/linkedin/i),
      github: link(/github/i),
      website: link(/website|portfolio/i),
    };
  }

  /** An unsure question asks for a detail only when the detail's name is the whole of it. */
  function detail(question) {
    const asked = key(question);
    const unsure = isUnsure(question);
    return DETAILS.find(([, words]) => {
      const found = words.exec(asked)?.[0];
      return unsure ? found === asked : found !== undefined;
    })?.[0];
  }

  return { key, isPrivate, isUnsure, details, detail };
})();
