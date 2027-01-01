// Made from src/domain/questions.ts and private-questions.ts by "pnpm extension". Change them there, not here.
globalThis.applitariRules = (() => {
  /** What a form asks that the app won't touch: never saved, answered or sent to Claude. */

  /** Matches any of these as whole words. Each may be a pattern. */
  const words = (...any) => new RegExp(String.raw`\b(?:${any.join("|")})\b`);

  /** 13 to 99, in digits or in words. A smaller number is more often years of experience. */
  const AN_AGE =
    "(?:1[3-9]|[2-9][0-9]|(?:thir|four|fif|six|seven|eigh|nine)teen|" +
    "(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: (?:one|two|three|four|five|six|seven|eight|nine))?)";
  const YEARS = "(?:years?|yrs?)";
  const THAN = "(?:over|under|above|below|at least|at most|older than|younger than|more than|less than)";
  const YOU_ARE = "(?:are you|you are|youre|am i|i am|im|must be)";
  const NOT_AN_AGE = "(?! (?:hours?|hrs?|minutes?|days?|weeks?|months?|miles?|km|percent|people)\\b)";

  /** Each is matched against a question's key, so it is lower case with single spaces. */
  const PRIVATE = [
    // Race, ethnicity and national origin
    /racial|ethnic|indigen|caucasian/,
    words("races?", "hispanics?", "latin(?:o|a|x|e)s?", "latin americans?", "chican[oa]s?", "mestiz[oa]s?"),
    words("blacks?", "whites?", "asians?", "africans?", "afro", "arabs?", "indians?", "middle eastern", "caribbean"),
    words("native (?:americans?|hawaiians?|alaskans?)", "alaskan? natives?", "are you (?:a )?native$", "hawaiians?"),
    words("islanders?", "samoans?", "chamorros?", "first nations?", "aboriginals?", "maoris?", "inuit", "metis"),
    words(
      "gypsy",
      "gypsies",
      "roma",
      "romany",
      "irish travellers?",
      "tribal",
      "(?:enrolled|what|which|a) tribe",
      "castes?",
    ),
    words("(?:person|people|man|men|woman|women) of colou?r", "bipoc", "skin colou?r", "minorit(?:y|ies)"),
    words("under ?represented", "protected (?:class|classes|groups?|category|categories|characteristics?)"),
    words("nationalit(?:y|ies)", "national origins?", "countr(?:y|ies) of origin", "ancestr(?:y|al)", "ancestors?"),
    words(
      "where are you (?:\\w+ )?from",
      "originally from",
      "bame",
      "bme",
      "community background",
      "romani",
      "travell?er community",
    ),
    words(
      "culturally and linguistically",
      "cald",
      "torres strait",
      "mother tongue",
      "native (?:place|languages?)",
      "domicile",
    ),
    words("sc st", "st sc", "obc", "ews", "scheduled (?:castes?|tribes?)", "backward class(?:es)?"),
    words(
      "(?:your|current|other|dual|what|which|countr(?:y|ies) of) citizenships?",
      "^citizenships?$",
      "citizenship status",
    ),
    words("dual citizens?", "citizen of", "(?:eu|eea|foreign|dual|third country) nationals?", "refugees?", "asylum"),
    words("heritage", "(?:of|by) (?!gradient )(?:\\w+ )?descent"),
    // Many of these are languages too: "Do you speak Chinese?" is fine, and so is citizenship.
    words(
      `(?:${YOU_ARE}|identify as|identity) (?:an? )?(?:chinese|japanese|korean|vietnamese|filipin[oa]|thai|pakistani|` +
        "bangladeshi|sri lankan|nepali|taiwanese|indonesian|malaysian|mexican|cuban|puerto rican|dominican|brazilian|" +
        "colombian|spanish|portuguese|italian|french|german|dutch|greek|polish|russian|ukrainian|english|scottish|" +
        "welsh|irish|british|american|canadian|australian|nigerian|ghanaian|kenyan|ethiopian|somali|egyptian|" +
        "moroccan|lebanese|syrian|iraqi|iranian|persian|afghan|turkish|israeli|palestinian)(?! (?:speak|citizen))",
    ),
    // Gender, pronouns and orientation
    /gender|sexual|lgb/,
    words(
      "sex",
      "sexes",
      "intersex",
      "males?",
      "females?",
      "m[ae]n",
      "wom[ae]n",
      "masculine",
      "feminine",
      "pregnan\\w+",
    ),
    words(
      "trans",
      "trans(?:man|men|woman|women|masc|femme?)",
      "are you cis",
      "non ?binary",
      "enby",
      "two ?spirit(?:ed)?",
    ),
    words(
      "pronouns?",
      "she her",
      "he him",
      "they them",
      "orientations?",
      "(?:are you|identify as|or) bi$",
      "hetero",
      "homo",
    ),
    words("gays?", "lesbians?", "queer", "straight", "aromantic", "mrs"),
    // Disability and health
    /disab|handicap|impair|neurodiver/,
    words("deaf", "deafblind", "blind", "hard of hearing", "hearing loss", "wheelchairs?", "amputees?", "paraly[sz]ed"),
    words("chronic", "illness(?:es)?", "medical (?:conditions?|history|issues?|problems?)", "medications?"),
    words("diagnosed with", "mental health", "(?:have|had) (?:(?:a|any) )?(?:diseases?|cancer)"),
    words("health (?:conditions?|problems?|issues?|history)", "(?:physical|mental) (?:conditions?|limitations?)"),
    words("autis\\w+", "neurotypical", "adhd", "dyslexi\\w+", "epilep\\w+", "diabet\\w+", "hiv", "ptsd", "bipolar"),
    words(
      "cc ?305",
      "special needs",
      "learning difficult(?:y|ies)",
      "(?:reasonable|need|require|any) (?:an )?accommodations?",
    ),
    words(
      "(?:reasonable|workplace|need|require|any) (?:any )?adjustments?",
      "long (?:term|standing) (?:\\w+ )?(?:conditions?|illness)",
      "access (?:needs|requirements)",
    ),
    words(
      "sick (?:days?|leave)",
      "sickness",
      "vaccinat\\w*",
      "blood (?:group|type)",
      "(?:your|my|^) ?(?:height|weight)$",
      "height and weight",
    ),
    // Military service
    /veteran/,
    words("military", "armed (?:forces?|services?)", "uniformed services?", "army", "navy", "naval", "air ?force"),
    words(
      "marines",
      "marine corps",
      "are you a marine",
      "coast ?guard",
      "space force",
      "national guard",
      "guardsm[ae]n",
    ),
    words(
      "reservists?",
      "in the (?:reserves?|guard|forces)",
      "raf",
      "active duty",
      "enlisted",
      "soldiers?",
      "national service",
    ),
    words(
      "service ?(?:members?|m[ae]n|wom[ae]n)",
      "(?:ever|you) served$",
      "discharged",
      "dd ?214",
      "wartime",
      "in combat",
    ),
    words("vets", "(?:a|protected|disabled|war|army|navy|era|us) vet", "vet status"),
    words("branch of service", "discharge status"),
    // Family and genes
    words("marital", "married", "spouses?", "divorced", "widow(?:ed|er)?", "^separated$", "genetic\\w*"),
    words(
      "(?:civil|domestic) partner(?:s|ships?)?",
      `${YOU_ARE} (?:\\w+ )?single$`,
      "^single$",
      "single (?:parent|mother|father)",
    ),
    words("(?:have|number of|how many) (?:any )?(?:children|kids|dependents?)", "dependants?", "^dependents?$"),
    words("family (?:status|situation|background|details|plans|planning|members?)", "your family(?! name)"),
    words("(?:start|starting|have|having|raise|raising) a family", "(?:mater|pater)nity", "parental leave"),
    words("child ?care", "carers?", "caring responsibilities", "(?:fathers?|mothers?|husbands?|wifes?) names?"),
    // Where a family stands, as the United Kingdom and Ireland ask it
    words(
      "free school meals",
      "socio ?economic",
      "household (?:earner|income)",
      "parents? (?:occupations?|jobs?|education)",
    ),
    // Politics, beliefs and unions
    words("politics", "political (?:part(?:y|ies)|opinions?|beliefs?|views?|affiliations?)", "philosophical"),
    words("(?:trade|labou?r) unions?", "union member(?:s|ship)?", "member of (?:a|any) union"),
    // Age and birth date
    /birth/,
    words("(?:plan|want|intend|expect) to retire"),
    words(
      "ages?",
      "aged",
      "born",
      "how old",
      "old enough",
      "d ?o ?b",
      "elderly",
      "senior citizens?",
      "are you a minor",
    ),
    words("(?:over|under|above|below|least|older than|younger than) (?:16|18|21)"),
    words(`(?:16|18|21)(?: ${YEARS})?(?: old)? plus`),
    words(`${AN_AGE}(?: ${YEARS})?(?: old| of age)?(?: or| and)? (?:older|younger|over|under|above|below)`),
    words(`${AN_AGE} (?:${YEARS} (?:old|young)|y ?o)`),
    words(`${YOU_ARE} (?:(?:currently|now|already) )?(?:(?:${THAN}|between) )?${AN_AGE}${NOT_AN_AGE}`),
    words("in (?:your|my) (?:(?:early|mid|late) )?(?:teens|[2-9]0 ?s|(?:twen|thir|for|fif|six|seven|eigh|nine)ties)"),
    words(`turn(?:ed|ing)? ${AN_AGE}`, `^${THAN} ${AN_AGE}$`),
    // Religion
    /religio|christian|muslim|islam|jewish|hindu|buddhis|atheis/,
    words("faiths?", "creed", "church(?:es)?", "mosques?", "synagogues?", "temples?", "gurdwaras?", "worship", "god"),
    words("pray(?:s|ers?|ing)?", "sabbath", "bible", "quran", "koran", "torah", "hijabs?", "turbans?", "spiritual\\w*"),
    words("catholic\\w*", "protestants?", "orthodox", "evangelicals?", "baptists?", "methodists?", "lutherans?"),
    words("presbyterians?", "anglicans?", "episcopal\\w*", "pentecostals?", "mormons?", "latter day saints?"),
    words(
      "jehovahs?",
      "adventists?",
      "quakers?",
      "amish",
      "mennonites?",
      "moslems?",
      "sunni",
      "shia",
      "shiite",
      "sufi",
    ),
    words("jews?", "judaism", "sikh\\w*", "jains?", "jainism", "bahai", "zoroastrian\\w*", "taois\\w+", "shinto"),
    words("pagans?", "wicca\\w*", "rastafari\\w*", "scientolog\\w+", "unitarians?"),
    // "Cloud-agnostic" is about software.
    words(`(?:${YOU_ARE}|as|or) (?:an )?agnostic`, "^agnostic"),
    // Criminal record
    /convict|felon|misdemean|arrest|prison|incarcerat/,
    words("criminals?", "crimes?", "offen[cs]es?", "offenders?", "jail\\w*", "parole\\w*", "probation(?! period)"),
    words(
      "guilty",
      "no contest",
      "nolo contendere",
      "indict(?:ed|ments?)",
      "charged with",
      "(?:pending|criminal) charges?",
    ),
    words(
      "expunged",
      "outstanding warrants?",
      "police (?:records?|cautions?)",
      "cautioned",
      "in custody",
      "br(?:oken|eak|oke) (?:the|any|a) laws?",
      "dui",
      "dwi",
      "court martial\\w*",
    ),
    // Passwords and other ways in
    /password|passcode|passphrase/,
    words("pass (?:words?|codes?|phrases?)", "passwd", "pwd", "pins?", "maiden name", "otp", "secret (?:word|answer)"),
    words(
      "(?:security|secret) (?:questions?|answers?|codes?)",
      "(?:access|verification|one time|two factor|recovery) codes?",
    ),
    // Government numbers
    /passport|social ?security/,
    words("social insurance", "s ?s ?ns?", "sins?", "itins?", "national insurance", "ni (?:number|no)", "nino"),
    words("^social$", "^a number$", "pan (?:card|number)", "ein"),
    words(
      "(?:your|my) social$",
      "taxpayers?",
      "aadhaa?r",
      "adhaa?r",
      "tins?",
      "utr",
      "nric",
      "cpf",
      "curp",
      "bsn",
      "dni",
      "tfn",
    ),
    words("(?:tax|national|government|state|voter)(?: issued)? (?:ids?|identification|identity)", "voter registration"),
    words("(?:tax|national|government|nhs|medicare|medicaid|vat)(?: file| reference)? (?:numbers?|no)"),
    words("(?:id|identity|identification) (?:cards?|numbers?|no)", "alien", "uscis", "i ?94"),
    words("(?:green card|resident card|visa|immigration|residence permit|work permit) (?:numbers?|no|id)"),
    words(
      "licen[cs]e (?:numbers?|no|id)",
      "pps",
      "ppsn",
      "(?:your |^)pan$",
      "pan no",
      "uan",
      "ration card",
      "share code",
    ),
    words("(?:pf|epf|esic?|dbs|wwcc?|blue card|working with children(?: check)?)(?: \\w+)? (?:numbers?|no)"),
    // On its own it is a box for the number. "Do you have a driver's license?" is not.
    /^(your )?(drivers?|driving) licen[cs]e$/,
    // The same in the languages forms in Europe are written in, where the words can't be anything else
    words("familienstand", "konfession", "\\w*behinder\\w*", "staatsangehorigkeit", "staatsburgerschaft", "geschlecht"),
    words(
      "geburts\\w*",
      "geboren",
      "schwanger\\w*",
      "vorstrafen?",
      "steuer ?(?:id\\w*|nummer)",
      "sozialversicherung\\w*",
    ),
    words(
      "nationalite",
      "etat civil",
      "situation (?:familiale|de famille)",
      "naissance",
      "casier judiciaire",
      "securite sociale",
    ),
    words("nacionalidade?", "estado civil", "discapacidad\\w*", "nacimiento", "embaraza\\w*", "antecedentes penales"),
    words("seguridad social", "nascimento", "deficiencia", "stato civile", "cittadinanza", "nascita", "codice fiscale"),
    words("geslacht", "geboorte\\w*", "burgerlijke staat", "nationaliteit", "burgerservicenummer", "zwanger\\w*"),
    words("pesel", "urodzenia", "stan cywilny", "obywatelstwo", "personnummer", "medborgarskap", "henkilotunnus"),
  ];

  /** The questions a job form asks: which are the same one, and which Applitari won't touch. */

  const PRIVATE_QUESTION =
    "Applitari never saves or drafts answers to questions like this, so answer it on the form yourself.";

  const UNSURE_QUESTION =
    "Applitari can’t tell whether this asks something private, so say that it asks nothing private or answer it on the form.";

  /** English words that forms use. None is also a common word in the languages of `SHARED_WORDS`. */
  const ENGLISH_WORDS = new Set(
    `about accept additional address agnostic agree and any anyone anything applied apply are around
attached authorized available based be before being biggest both bring build building built by
cannot choose citizen city commute company could country county ctc current currently customers day days degree
deployed descent desired device did does drivers driving each earliest education eight eligible
eircode email employed employee employment enjoy enterprise examples expectations expected experience
explain family favorite first five forename forenames from give given have hear heard here highest hourly hours how if interest
interested interests its join know known lakh lakhs language languages latest learn least legally length
license like looking love make manage managed many may mean medical month months more most much must
my need new next now number offer one only other our out own people period phone pincode please postcode preferred
previous previously probation profile pronunciation proud provide query reason referral referred
references relocate relocation request require required requirements right salary say seeking select
served shift should slow solved some something speak street strength strengths string suburb supplier
suppliers surname systems telephone tell than thank that the their them there these they thing things think this those
three title today town travel two united university url us used using way weakness weeks were what whats
when where whether which who whom whose why willing with within without work worked working would
write year years yes yet you your youre yourself youve zip`.split(/\s+/),
  );

  /**
   * English words, and names used everywhere, that are also common in Spanish, French, German,
   * Portuguese, Italian or Dutch. They count as English only beside one of `ENGLISH_WORDS`.
   */
  const SHARED_WORDS = new Set(
    `a all alter am an analytics as at background been benchmarks best bi business call can check cloud
code come cover customer cv data date dates describe description diagnose do dont driver e employer
en familiar fix for four full genre github gradient graduation had hard has he i in information
interview is job last letter level licence link linkedin links location long mail man manager me
minimum mobile model name native no notice of office on open or over page past per personal place
plan portfolio position postal problem product production province range rate record relevant resume résumé
role school see sex sexe show skills so source sponsorship start state team time to tools trace type
upload use valid vet want was we website week weekend weekends will zone`.split(/\s+/),
  );

  /** Labels made only of `SHARED_WORDS` that are English as a whole. */
  const ENGLISH_PHRASES = words("cover letter", "full name", "last name", "start date", "^province$");

  /**
   * One key for a question however it is typed: case, punctuation, "*" and "(required)" aside. A "+" or
   * "#" that ends a word is part of its name, so C, C++ and C# stay three questions.
   */
  function questionKey(text) {
    return text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\((required|optional)\)/g, " ")
      .replace(/['’]/g, "")
      .replace(/(?<=[\p{L}\p{N}+])\+/gu, " plus ")
      .replace(/(?<=[\p{L}\p{N}])#/gu, " sharp ")
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim();
  }

  /** True for what is never saved, answered or sent to Claude. When unsure, a question is private. */
  function isPrivate(text) {
    // "License#" asks for a number here, where in a key "#" is the end of a name such as C#.
    const spelled = withoutAccents(text).replace(/\+/g, " plus ").replace(/#/g, " number ");
    return [spelled, splitFieldName(spelled)].some((asked) => {
      const key = questionKey(asked);
      return PRIVATE.some((pattern) => pattern.test(key));
    });
  }

  /**
   * True for a question that isn't private but can't be told to be English, so `isPrivate` may have
   * missed what it asks: the person says whether it does.
   */
  function isUnsure(text) {
    if (isPrivate(text)) return false;
    if (/(?!\p{Script=Latin})\p{L}/u.test(text.normalize("NFKC"))) return true;
    const asked = wordsOf(text);
    const english = asked.some((word) => ENGLISH_WORDS.has(word)) || ENGLISH_PHRASES.test(asked.join(" "));
    const known = asked.filter((word) => ENGLISH_WORDS.has(word) || SHARED_WORDS.has(word)).length;
    return !english || known * 2 < asked.length;
  }

  /** A question's words, numbers and signs aside. A form field's name has its words run together. */
  function wordsOf(text) {
    const spaced = /\s/.test(text.trim()) ? text : splitFieldName(text);
    return questionKey(spaced.replace(/[+#]/g, " "))
      .split(" ")
      .filter((word) => /\p{L}/u.test(word));
  }

  function withoutAccents(text) {
    return text.normalize("NFKD").replace(/\p{M}/gu, "");
  }

  /** "dateOfBirth" as "date Of Birth", "SSNLast4" as "SSN Last 4". */
  function splitFieldName(text) {
    return text
      .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
      .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
      .replace(/(\p{L})(\p{N})/gu, "$1 $2")
      .replace(/(\p{N})(\p{L})/gu, "$1 $2");
  }

  return { questionKey, isPrivate, isUnsure };
})();
