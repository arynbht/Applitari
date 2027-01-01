/** What a form asks that the app won't touch: never saved, answered or sent to Claude. */

/** Matches any of these as whole words. Each may be a pattern. */
export const words = (...any: string[]) => new RegExp(String.raw`\b(?:${any.join("|")})\b`);

/** 13 to 99, in digits or in words. A smaller number is more often years of experience. */
const AN_AGE =
  "(?:1[3-9]|[2-9][0-9]|(?:thir|four|fif|six|seven|eigh|nine)teen|" +
  "(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: (?:one|two|three|four|five|six|seven|eight|nine))?)";
const YEARS = "(?:years?|yrs?)";
const THAN = "(?:over|under|above|below|at least|at most|older than|younger than|more than|less than)";
const YOU_ARE = "(?:are you|you are|youre|am i|i am|im|must be)";
const NOT_AN_AGE = "(?! (?:hours?|hrs?|minutes?|days?|weeks?|months?|miles?|km|percent|people)\\b)";

/** Each is matched against a question's key, so it is lower case with single spaces. */
export const PRIVATE = [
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
    "(?:your|my|^) ?(?:first|home) language$",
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
  words("sex", "sexes", "intersex", "males?", "females?", "m[ae]n", "wom[ae]n", "masculine", "feminine", "pregnan\\w+"),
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
  words(
    "(?:your|my|good|poor|ill) (?:general )?health(?! ?(?:care|insurance))",
    "(?:have|any|your) (?:\\w+ )?allergies",
  ),
  // A smoke test, and serving alcohol, are work.
  words(
    "(?:do|did|have|if) you (?:\\w+ )?(?:smoked?|vaped?)(?! test)",
    "(?:non )?smokers?",
    "^smoking$",
    "smoking (?:status|habits?)",
    "nicotine",
    "tobacco",
    "vaping",
  ),
  words(
    "(?:drink|consume|use) (?:any )?alcohol",
    "you drink$",
    "(?:use|used|take|taken) (?:any )?(?:\\w+ )?drugs",
    "(?:illegal|illicit|recreational) drugs?",
  ),
  // Military service
  /veteran/,
  words("military", "armed (?:forces?|services?)", "uniformed services?", "army", "navy", "naval", "air ?force"),
  words("marines", "marine corps", "are you a marine", "coast ?guard", "space force", "national guard", "guardsm[ae]n"),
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
  words(`${YOU_ARE} (?:an? )?parents?(?! compan)`, "parents? or (?:legal )?guardians?", "^parents?$"),
  words("^any (?:children|kids)$", "you live with$", "(?:live|living) alone"),
  words(`${YOU_ARE} (?:dating|expecting$|engaged$|expecting a (?:baby|child)|seeing (?:any|some)(?:one|body))`),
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
  words("ages?", "aged", "born", "how old", "old enough", "d ?o ?b", "elderly", "senior citizens?", "are you a minor"),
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
  words("jehovahs?", "adventists?", "quakers?", "amish", "mennonites?", "moslems?", "sunni", "shia", "shiite", "sufi"),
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
