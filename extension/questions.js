// What a form's plain fields ask for. Which questions are the same, and which are private, comes
// from rules.js.
globalThis.applitariQuestions = (() => {
  const { questionKey: key, isPrivate } = globalThis.applitariRules;

  const DETAILS = [
    ["first", /^(legal |preferred )?first name$/],
    ["last", /^(legal )?last name$/],
    ["name", /^(your )?(full |legal )?name$/],
    ["email", /^e ?mail( address)?$/],
    ["phone", /^(mobile |cell )?phone( number)?$/],
    ["place", /^(current )?(location|city)( city)?$/],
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

  const detail = (question) => DETAILS.find(([, words]) => words.test(key(question)))?.[0];
  return { key, isPrivate, details, detail };
})();
