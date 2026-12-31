// What a form's question means. Plain sums, shared by the page script and its tests.
// `key` has to give the same answer as `questionKey` in src/domain/questions.ts, and `isPrivate`
// has to catch everything that `isPrivate` there does. extension/questions.test.ts checks both.
globalThis.vocatariQuestions = (() => {
  const key = (text) =>
    text
      .toLowerCase()
      .replace(/[*✱]|\(required\)|\brequired\b/g, "")
      .replace(/[^\p{L}\p{N}$]+/gu, " ")
      .trim();

  // The person answers these by hand, every time. When unsure, a question is private.
  const PRIVATE = new RegExp(
    [
      "gender|pronoun|\\bsex\\b|sexual|orientation|transgender|lgbt",
      "\\brace\\b|racial|ethnic|hispanic|latin[oax]",
      "veteran|military|disab|medical|pregnan|marital",
      "birth|\\bage\\b|how old|religio",
      "social security|\\bssn\\b|passport|driver s licen|national id|tax id",
      "criminal|convict|felony|arrest|password",
    ].join("|"),
  );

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
  return { key, isPrivate: (text) => PRIVATE.test(key(text)), details, detail };
})();
