// Made by "pnpm extension" from src/domain/questions.ts and the lists it reads. Change them there, not here.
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

  const STATE = "(?:state|public|government|welfare|housing|unemployment|disability|child|sickness|incapacity|snap)";
  const GETS = "(?:receiv(?:e|ed|ing)|claim(?:ed|ing)?|draw(?:ing)?)";

  /** Bank details, and money someone lives on that isn't pay. Matched like `PRIVATE`. */
  const PRIVATE_MONEY = [
    words(
      "(?:your|my|bank|account|^) ?sort codes?",
      "iban",
      "ifsc",
      "bsb",
      "bic",
      "(?:bank|^) ?swift code",
      "routing (?:numbers?|no|code)",
    ),
    words(
      "(?:your|my|bank|^) ?account (?:numbers?|no)",
      "(?:your|my) bank account",
      "bank(?:ing)? (?:account )?details",
      "bank transit",
    ),
    words("number of (?:your|the|my) (?:bank )?account", "direct deposit (?:details|information)"),
    words(
      "(?:credit|debit|bank|payment) card (?:numbers?|no|details)",
      "(?:your|my|^) ?card (?:numbers?|no|details)",
      "cv[vc]2?",
    ),
    words("(?:your|my|have a|number (?:of|on) (?:your|the)) (?:credit|debit|bank|payment) card$"),
    // What an employer offers, and what unit tests are good for, are benefits too.
    words(`${GETS} (?:\\w+ ){0,2}benefits?`, `benefits? (?:do|did|are|have) you (?:\\w+ )?${GETS}$`),
    words("(?:you|been|currently|anyone|family) on (?:\\w+ )?(?:benefits?|welfare)", `${GETS} (?:\\w+ )?welfare`),
    words(`${STATE} benefits?(?! (?:admin\\w*|systems?|software|programs?|programmes?|polic\\w+|law|experience))`),
    words("universal credit", "public assistance", "food stamps", "tanf", "income support", "job ?seekers? allowance"),
  ];

  /**
   * Words an employer may be named after that ask something private when a question is built around
   * them. Such a name never makes a question ordinary. They aren't refused in a question: many mean
   * something harmless in another language.
   */

  /** Private in one of the languages forms are written in. One of them in a name is enough. */
  const PRIVATE_ABROAD =
    `abstammung afkomst agama aile alder alkuperä alter ammattiliitto anak antecedentes asawa aviomies barn behinderung
bekar benh betegség blutgruppe boală boşanmış buntis børn cacat casada casado casier celibe cerai choroba cinsiyet
ciąża color colore concai copii copil cor couleur credință creencia crença croyance család célibataire căsătorit
deficiência din disabilità discapacidad divorciado divorcé divorziato divorțat doença dzieci dziecko dítě děti
echtgenoot edad egészség ehe ehefrau ehemann embarazada embarazo enceinte enfant enfants enfermedad engelli esposa
esposo etnia età evli fackförbund fagforening faj famiglia familia familie familj famille família fe fede feleség
figli figlio filhos fogyatékosság foi funktionsnedsättning fé férj geburtsjahr gehuwd geloof gen genere genre
gescheiden geschieden geschlecht geslacht gesundheit gesundheitszustand gewerkschaft gewicht gezin gezondheid
giadinh gift gioitinh glaube godsdienst gravid gravidanza gravidez graviditet grossesse grávida größe gyerek gyermek
género gênero hamil hamile handicap hastalık hautfarbe helbred herkunft hijo hijos hit honnhan hudfarve hudfärg
huidskleur házas hälsa idade ikä iman inanç incinta invalidità istri kalusugan kapansanan kasal kasarian keluarga
kesehatan khuyettat kind kinder kinderen kirche kone konfession kor krankheit krankheiten köken kön køn lahi lajang
langue lapset lapsi ledig leeftijd lesbisch maka make maladie malattia man mand mangthai manžel manželka mari marido
marito marié maternelle menikah minusvalía moglie muttersprache mąż naimisissa nem nemoc niepełnosprawność nikah
nubile náboženství odbory ogift ongehuwd oprindelse orientation origem origen origine pamilya pananampalataya partai
partei parti partia partid partido partij partito peau pele pelle penyakit perhe piel pochodzenie pohlaví postižení
puolue párt płeć původ race ras rasa raskaana raskaus rasse rasă raucher raza razza raça religia religie religion
religione religião religión relihiyon rodina rodzina rotu rozvedený rozwiedziony sairaus sakit salud salute santé
sarcină saúde sağlık schwangerschaft schwerbehinderung schwul sendika sesso sex sexe sexo sexualität sindacato
sindicat sindicato sjukdom skild skilt solteiro soltera soltero soț soție sposato staatsbürgerschaft strana suami
suckhoe suku sukupuoli sygdom syndicat szakszervezet származás sănătate terhes terveys tongiao tro tuoi těhotenství
ugift umur ursprung usia usko uskonto vaimo vakbond vallás vamma vdaná verheiratet vorstrafe vrouw vârstă víra věk
wiara wiek yaş zamężna zdraví zdrowie ziekte zwangerschap związek âge ålder çocuk çocuklar épouse ırk żona żonaty
ženatý`.split(/\s+/);

  /** English words left out of `ENGLISH_WORDS`. They count when a name has no other word, unlike "Fennick Health". */
  const PRIVATE_AT_HOME = new Set(
    `addiction alcohol allergy ancestry belief beliefs believe body born brother cancer category child children class
color colour community condition conditions court crime daughter depression diet drug drugs family father friend
genes group health husband identity ill illness injury kid kids kin law medicine mother origin origins parent
parents partner party police record relationship relative relatives roots sickness sister smoke son status surgery
therapy tribe union vote voting weight wife`.split(/\s+/),
  );

  /**
   * The words Applitari knows. A question with any other word in it may ask something private that
   * `PRIVATE` has no word for, so the person is asked. Before adding one, think what it could ask about
   * when every word around it is known: "fast" can be about religion, and "due" about a child.
   */

  /**
   * English words that forms use, without the plurals and the -ed and -ing forms that `isKnown` makes.
   * None is also a common word in the languages of `SHARED_WORDS`.
   */
  const ENGLISH_WORDS = new Set(
    `ability able about above abstract academy accelerate accelerator accept access accessory accomplish accomplishment
accordingly accountability accountable accounted accounting accreditation accredited accrual accuracy accurate
accurately achieve achievement acknowledge acoustic acquire acquisitions acronym across acting actively activities
acumen adapt added addendum adding addition additional additionally address adhere adjacent adjust adjustable
administer administrator adopt advance advantage adventure advert advertisement advertising advice advise adviser
advisor aerospace aesthetic affect affiliate affirm afford affordable after afternoon again against agency aggregate
aggressive agile agnostic ago agree agreement agricultural agronomy ahead aid aim alarms alerts algebra algorithm
align alike allocate allocation allow almost along already alternate alternatively although altogether always
ambiguity ambiguous ambitions ambitious amend amendment among amount analogy analysis analyst analytical analyze
anchor and anecdote animated animations animator annotate annotation announce announcement annual annually annum
anomaly anonymised anonymized another answer antenna anticipate antivirus any anybody anyone anything anytime anywhere
apartment apparel apparent appealing appeals appear appliance applicant apply appointed appointment appreciate
appreciation apprentice apprenticeship approach appropriate approval approve approximately aptitude arbitrary
architects archive are areas arent argue around arrange array arrived arriving artefact articulate artifact artisan
artwork ask asphalt assemble assembly assertive assess assessment asset assign assignment assist assistant associate
assuming assumption assured astronomy async asynchronous atmosphere attach attachment attainment attempt attendance
attended attentive attract attribute attrition auction audit authenticate authentication author authorised
authorization authorized automate automatic automatically automation automotive autonomous autonomy autumn
availability available average aviation avoid awards aware awareness away axle bachelors back backend backfill
backlink backlog backpack backup bags bake bakery balanced balancing banner banquet barcode barely barista barrier
bars bartender baseball based basic basically basketball batch bath battery be beat became because become before
beginning begins begun behalf behind being below benchmarking beneficial benefit beside bet better between beverage
bicycle bidding bigger biggest bike bilingual billing billion binary binder biochemistry bioinformatics biology
biotech blank blend blocking blocks bloggers blogging blow blueprint board boiler bonuses book bookkeeper bookkeeping
bookshop boost bootcamp boots bootstrap boring borrow both bottle bottleneck bottom bound boundary bowl boxes
brainstorm brake branding brands brass break breakdown bricklaying bridge briefing briefly briefs brilliant bring
broad broadcasting broader broadly brochure broke broken broker brought browser bs bsc budgeted budgeting budgets
buffer buffet bug build built bulk bullet bunch bundle burner burning burst busy but button buy buyer by cabling
cached caching cafeteria calculate calculation calendar calibrate calibration calibre callback called calling callout
calls came cameras campaign canceled cancelled candidate cannot canvas capability capacity capture cardboard career
careful carefully carpenter carpentry carpool carriers carry cars cart cash cashier cast casual catalog catalogues
catch cater causal caused causing cdl celebrate celebration century ceramics ceremony certainly certificate
certification certify chain chairs challenged challenges challenging chamber changed changes changing channels chapter
characteristics characters charity chart chase chatbot cheap cheaper checkbox checked checking checkout checks
chemical chemistry choice choose chores chosen chronological chunk circle circuits citizen city claimed clarify
clarity class classical classification classified classifier classroom cleaned cleaning clear clearance clearly
clerical clerk click climate clock cloning close closely closeout closer closest closure clothes clue cluster cnc
coached coaching coast coatings cocktail codebase coding collaborate collaborator collateral colleague collect
collectively colleges column columnist combination combine comedy comes comfortable comfortably coming commented
comments commercially commissioned commissioner commissions commit commitment common communicate commute company
compared comparing comparison compartment compelling compensate compensation compete competition competitive
competitor compile compiler complaining complaint complement completed completely completing completion complexity
compliance compliant complicated comply component composed compost compound comprehensive compress compressor
compromise compute concentrate concepts conceptual concern concierge concise concluded concrete concurrency concurrent
condense conduct confer conference confidence confident confidential configuration configure confirm conflicting
conflicts confused confusing congestion connect connection consecutive consensus consent consequence consequently
considerably considered considering consignment consist consistency consistent consistently consolidate constantly
constraint construct consult consultancy consultant consultative consumer contacted contactless contain container
contemporary contest contingency continued continues continuing continuous continuously contracting contractor
contracts contractual contrast contribute contributions controlled controller controls convenience convenient
conventional conversations conversion convert conveyor convince cook cooling cooperate cooperation coordinate
coordinator copy copywriter copywriting core corner corporate corrected correcting correction correctly correlation
correspondence corridor cosmetic costing costly costs could couldnt count counter country county coupon courier
coursework couture coverage covered covering covers coworker crafted crafting craftsman craftsmanship crash created
creates creating creation creative creativity credibility credible crew criteria criterion critical critically
criticism cron crop cross crossfunctional crosswalk crucial csv ctc curate curiosity curious currency current
currently curriculum curve cushion custom customers customise customization customize cutover cutter cutting cyber
cybersecurity cycles daily dairy damage damp dashboard dashcam databases dataset dated daunting day deadline deadlock
deal dealt dear debit debug debugger decade decentralized decided deciding decision decisive deck declared declaring
decommission decorated decorating decoration decouple decrease decrypt dedicated dedication deduct deduction deep
default defect defend defensive deferred defined defines defining definitions degree delay delegate delegation delete
deliberately deliver deliverable delivery demand demonstrate department depend dependable dependency deploy deployment
depot deprecate depth derivative described describes describing descriptor designated designed designer designing
designs desired desk desktop despite detailed detect detection determine develop developer development device devoted
diagnostic diagonal diagram dictionary did didnt differ difference different differential differently difficult
diligence diligent dimensional dining dinner directed directions directly disagree disagreement disappointed
disappointing disappointment disassemble disaster disciplines discount discover discovery discuss dishwasher
dishwashing dispatch dispatcher display disposal dispute disruption dissatisfied dissertation distinct distinguish
distraction distributed distributor districts diversify divide docking documentary documentation documented does
doesnt doing domains donate donation done donor doors doorstep doubt dough down downloaded downloading downtime dozen
draft draughtsman draw drawn drill driven drivers driving drone dropped dropping dry drywall dual duct dumped duration
during duty dwell dynamic each eager earlier earliest early earn earthworks ease easier easiest easily eastern easy
ecology ecommerce economically economics economy ecosystem edge edited editing educate education educational effective
effectively effectiveness efficiency efficient eight eighteen eighth eighty eircode either elaborate elastic elective
electrical electrician electricity electronics elementary elevation elevator eleven elicit eligibility eligible
eliminate elimination eloquent else email embark embedded embedding embrace emergency emission empathetic empathise
empathize empathy emphasis empirical employability employable employed employee employers employment empower emulate
enable encompass encounter encourage encrypt encryption endeavor endeavour ended ending endorse endorsement endpoint
ends endurance energetic energy enforce enforcement engaging engine engineer english enhance enjoy enjoyable enormous
enough enquiry enrol enroll enrollment enrolment ensure enter enterprise entertain entertainment enthusiasm
enthusiastic entire entirely entitled entity entrepreneur entrepreneurial entrepreneurship entry environment envision
epoch equal equation equipment equipped equity ergonomic erosion errand escalate escalation especially essay essential
essentially establish estimate ethical etiquette evaluate evaluation evening eventually ever every everyday everyone
everything everywhere evidence evolution evolve exactly exam examine example excavation excavator exceed except
exceptional exceptions excess exchange excite excitement excluding exclusively execute execution executive exercises
exhibit exhibition exist exit expand expansion expect expectation expedite expense expensive experience experimental
experiments expertise explain explanation explanatory explicitly exploratory explore exponential exported exporting
exposed expressing extend extensive extensively extent external extract extraction extracurricular extremely eyewear
fabricate facade faced facilitate facility facing fact factory fail failover failsafe failure fairly fallback farm
farmer fastener faster fastest faulty favorite favourite fax feasibility feasible feature february fee feedback
feeding feels feet fertilizer fewer fiber fibre fidelity fiduciary field fieldwork fifteen fifth fifty figured files
filing filled filler filling filmed filming filter finalise finalist finalize finally finding finds finest finetuned
finetuning finish fintech firewall first fishing fits fitted fitting five fixed fixing fixture flagship fleet
flexibility flexible flight floating floor florist flour flow fluency fluent fluently flyer flying focused focuses
focusing follow food foodservice foolish footage footprint footwear forecast forefront foreman forename forensic
foresee forest forestry forklift formally formatting formed formerly forms formulate formulation forty forums forward
found foundations founder fourth fragile frame framework franchise freelance freely freezer freight frequency frequent
frequently fresh friday friendly from frontend frustrating frustration fuel fulfil fulfill fulfillment fulfilment
fulltime fully function functional functionality funded funding fundraising funds funnel furnace furniture further
fuse future gain gallery galley gallon gamification gaming gantt gap garden garment gaskets gates gather gauge gbp ged
generalist generally generate generator generic geographical geography geometry get give given glassware glaze
globally glossary gmp goal goes going gone good goodwill got governance government graded grades grading gradually
graduate grammar granted grants granular graph graphic graphite grateful great greater greatest greatly greenfield
grey grid grill grit grocery groom ground groundwork grout grow grown growth guarantee guard guess guest guidance
guided guideline guides gym h1b habit haccp hackathon halfway handbag handbook handheld handled handlers handles
handover hands handwriting handyman hanging happen happier happily hardcopy hardest hardware harness harvest hashing
hashtags hasnt hauling have hazard hazardous head headcount headline headphones headquarters headset headway heap
heard heated heavily hedge helpdesk helped helpful helping helps here hide hierarchy high higher highest highlight
highly highway hills hindsight hire historic historical history hits hitting hobbies hoist holds hole holiday holistic
homeschool homework honest honestly honesty honors honour hope horticulture host hostel hotline hour hourly housing
how however humility hundred hurdle hvac hybrid hydraulic hypotheses hypothesis iconic ideally ideation idempotency
idempotent identical identifying iec if ignored ignoring illustrate illustration im imaginative imagined imbalance
immediate immediately immersive imminent imperative imperfect implement implementation implied import importantly
impressed impressions impressive improve improvement inbound inbox incentive incentivize inch incidents inclined
included includes including incoming incorporate incorrect incorrectly increase increasingly incremental independently
indexed indexing indicate indicative indicator individually induction industry inference influenced influencer
influential infographic inform informal informative infrastructure ingredient inhouse initial initially initiate
initiatives inner innovate innovations innovative innovator input inquiry inr insert inside insight insightful inspect
inspection inspectors inspire install installers instantly instead instinct institute institutional instructed
instructions instructor insulation insurance intact intake integrate integrations intend intensive interact
interaction interchange interdepartmental interdisciplinary interest interface intermediate internship
interoperability interpersonal interpret interpreter interrupted interviewed interviewing interviews into intranet
introduced intuition intuitive invent invention inventor inventory invest investigate investigator investment
investors invited inviting invoice involve involvement irrigation isnt issued issues itemize items iterate iteration
iterative itinerary its ive jacket janitor janitorial january jewellery jewelry jig join joinery jointly joking
journalism journals journey judges judgment juggle july june justify kaizen kanban keen keep kept keynote keys keyword
kick kiosk kitchen kits knew knitting knot know knowledge known labeled labeling labelled labelling labels laboratory
lack ladder lake lakh lamp landed landing landscaping lanes language largely larger largest lately latency latest
lathe launch laundering laundry lawfully lawn lay layer layoff layout lbs lead leaders leadership leaflet lean learn
learner learnt lease least leave lecturer ledger left legacy legally legislation leisure lender length lengthy less
lesson lets letterhead letting levels leverage liaise librarian library license lifecycle lifeguard lifelong lifted
lifting lighting lights like likelihood likely limit limitation lines lineup linked linking linting liquidity listed
listening listing lists literature little lived lively lives livestock living load loader lobby locally locate lock
lockout locksmith log logic logical logistics longer longest longterm look loose losing lot love low lower lowest
lubricate luggage lumber luxury machined machinery machining machinist made magazines mailing mainframe mainly
mainstream maintain maintenance majority make malfunction malware manage managerial managers mandate mandatory manner
manpower manually manufacture manufacturer manuscript many map march margin market masonry massive mastered masters
mastery matched matches matching math mathematical mathematics matter maximise maximize may maybe meal mean meaningful
meantime meanwhile measurable measure measurement mechanic mechanical mechanism medium meet members memo memorable
memory mentioned mentor mentorship menus merchandise merchant merged messaged messaging method methodology meticulous
metric microscope microscopy microservice mid middle midstream might migrate migration mileage milestone mindful minds
mindset minimise minimize mining missed missing mistake misunderstanding mitigate mitigation mixed mixing mixture mock
mockup modeling modelling moderate moderation moderator modernise modernize modify module momentum monday monetary
monetise monetization monetize money monitor monolith monolithic month monthly more morning mortar most mostly motion
motivate motivational motorcycle mould mount move movie msc much multidisciplinary multilingual multimedia
multinational multitask multithreaded multithreading mundane museums must mutex my myself named namely names narrative
nationally nationwide navigate near nearby nearest nearly neat necessary necessity need negotiable negotiate
negotiation neighborhood neighbourhood neither networking networks neural never new newcomer newer newest newly
newsletter newspaper newsroom next nicely niche nickname night nine ninety ninth nobody noise noncompete none
nonprofit nontechnical nontraditional noon normally north northern notably notation notebook noted notepad nothing
noticed notification notified noting now nuance number numeracy numerical nurse nurturing objection objective
objectively observability observations observed obsolete obstacle obtain obvious obviously occasional occasionally
occasions occur ocean october off offboarding offer officer offices officially officials offline offload offset
offshore offsite often oil omnichannel onboard once one ongoing only onsite onto opened openended openings openness
opens operate operational operations operators opportunity opposite optical optics optimal optimism optimistic
optimize optional orchestrate orchestration ordered ordering orders ordinance ordinary organic organised organization
organizational organized organizer organizing oriented originally origination osha other otherwise our ourselves out
outage outbound outcome outdoor outfitting outlet outline outperform outreach outside outsource outstanding ovens
overall overcame overcome overdue overflow overhaul overhead overlap overload overlooked overly overnight oversaw
overseas oversee overseen overtime overview overwhelming owed own owner ownership oxidation paced package packed
packer packet packing pager pagination paging paid paint painter pair palette pallet palletizing panels paperwork
paragraph paralegal parameter paraphrase parcel partial partially participate particles particularly partly passed
passing passionate passive pastry patch patent path pattern pay payable paycheck payment payout payroll payslip peak
pedagogical pedagogy peer penalty pencil pending penetration pens pentesting people perceive percent perceptive
perfectionist perfectly perform performer perfume perhaps period peripherals perishable perks permanently permission
permits permitted personable personalised personalize personally perspectives persuade persuasion persuasive petroleum
phased phd phishing phone phonetics photocopier photocopy photographer photographs photography physics pick pickup
pictures piece piloted pincode pinpoint pipeline pitch pivot placed placement placing plain plane planned planner
planogram plants plaster platforms playbook played player plays please plugin plumber plumbing pneumatic pocket
podcast pointless policy polished polite polling pool poor popularity populate portals portfolios portion portray
possess possibility possibly postcode posted potential pound powerful powers ppc ppe practical practically practiced
practices practicing practising pragmatic praise precious precise precisely precision predefined predict prediction
predictive prefer preferable preferably preference preliminary premises preparation prepare preparer prerequisite
presales presentation presented presenter presenting preservation preserve pressed pressure prestige prestigious
pretend pretty prevent preventative prevention preventive previous previously price primarily primary principle print
printer prior prioritisation prioritise prioritization prioritize priority privilege proactive probably probation
problematic problems procedures proceed process procurement produced producer produces producing productive
productively productivity products professionally proficiency proficient proficiently profile profiler profitability
profitable profits profound programmatic programmers programming programs progress projected projector projects
prominence prominent promised promises promising promos promote promotional prompt promptly pronounce pronunciation
proof proofread proofreader properly property proposals proposed prose prospect prospective prosper protect protective
protocols prototype proud proved proven provide provider provision proximity publicity publicly publish publisher pull
pump punctual punctuality pupils purchase purpose purposeful pursue push put puzzle pyramid qualifications qualify
qualitative quality quantify quantitative quantity quantum quarter quarterly query questioned questioning
questionnaire queues quick quicker quickly quiet quit quite quizzes quotas quoted quoting radius rail railway rain
raise rally ranging rank rankings rapidly rarely rated rates rather ratify rating ratio rationale raw reach reachable
reaction reactive read reader readily readings ready realise realistic realize really realtime rear reason reasonable
reasonably rebate rebrand rebuild rebuilt recall recap receipt receivable receive recently reception receptionist
recipe recipient reciprocity recognition recognize recollect recommend recommendation reconcile reconciliation
recorded recording recover recreate recreational recruit recruiter recruitment rectify recurring recycle redeploy
redesign redirect reduced reducing redundancy reengineer refactor reference referral referred referring refers refine
refinement refinery reflect reflection reforms refresh refresher refrigeration refrigerator refund refurbishment
regarding regardless register registration regression regularly regulated regulation regulator regulatory rehire
reimburse reimbursement reinforced reinvent reiterate relate release relevance reliability reliable reliably reliant
relief relocate relocation reluctant rely remain remarkable remedial remediate remediation remember remind reminder
remodel remotely removal remove render renewable renewal renovate renovation rented reorder reorganisation
reorganization repair repayment repeat repeatable repeatedly repetition repetitive rephrase replace replacement
replicate replication reply report reporter repository represent representative repurpose reputable reputation request
require requirement requisition reschedule rescue research researcher reseller reservation reserve reside residence
residency resident resign resilience resolution resolve resort resource resourceful resourcefulness respected
respectively respond response responsibility responsible responsive restful resting restock restrict restructure
resubmit result resumed retail retailer retain retention rethink return reusable reuse revamp revealed revenue reverse
reviewed reviewer reviewing reviews revise revision revisit revitalize reward rework rewrite rewritten rewrote rhythm
rice rid ride rigging right rigor rigorous rigour rise risks risky rivet road roadmap roles rollback rolled rolling
rollout roof room root roster rotas rotating rotation roughly round roundtable routine row rubric rule ruler run
runners rush safe safely safer safety said salad salary sample sander sandwich sanitation sanitize satisfaction
satisfy saturday save saver say scaffolding scalability scalable scaled scales scaling scan scanner scenarios schedule
schemas scheme scholarly scholarship schools scientific scientist scope scored scores scoring scout scrappy scratch
screen screenshot screenwriting script scrub scrum sculpture seal seamless seamstress searched searches searching
season seasonal seasonality seat secondary secondment seconds secretarial secretary sectional sections secure securely
security seed seek seem seen segmentation segmented segments select selection selective self selfmotivated sell seller
semesters semiconductor seminars sending seniority separately sequence serializable serialization serious seriously
served serverless servers serves servicing serving setback sets setting settle setup seventeen seventh seventy several
severance sewing shadowed shall shape sharding shareable shared shareholder shareholding shares sharing sharp shed
sheet shelf shelves shelving shield shift ship shipment shipper shipyard shoes shoot shopfloor shopper shops short
shortcut shorter shortlist shortly shots should shouldnt showcase showed showing shown showroom sides sight sigma sign
signage signals significance significant significantly signoff silo similarly simplify simply simulate simulation
simultaneous simultaneously since singer sitemap sitting situated sixteen sixth sixty sized sizes sizing skeptical
sketch skill skillful skillset skim slicing slide slight slightly slogan slots slow slower slowly small smaller
smarter smooth snapshot snippet soccer sociable socialmedia socket soft softball sold solder solely soloist solve
solvent some somebody somehow someone something sometimes somewhat somewhere sommelier soon sooner sop sophisticated
sorted sorting sound soup sourced sourcing south southern spa space spacious sparingly spatial speak speaker spearhead
specialise specialists speciality specialize specially specialty specifically specification specify specs speed spell
spend split spoke spoken spokesperson sponsored spontaneous sportswear spots spray spreading spreadsheet sprint squad
square stack staffed staffing staged stages stagger stained stairs stakeholders stamp standardise standardize
standards standing standpoint stands standup staple started starters starting starts startup stated statement states
stating stationery statistical statistically statistician statistics stats stay steel steering step steward
stewardship stick still stitching stocked stocking stockroom stocks stood stopped stopping storage stored storefront
storeroom stores storing story storyboard storytelling strategic strategically strategist strategy stream streamline
street strength strengthen stretch strictly string strip strive strong stronger strongest strongly structural
structured structuring struggle stubborn students study stuff styles stylist stylistic subcontractor subfield subject
sublet submission submit subscribe subscriber subscription subsequent subsequently subset subsidiary substantial
substantially substitute substitution subtitle suburb succeed success successful successfully succinct succinctly such
sudden suddenly sufficient suggest suggestion suitable suited suites suits summarise summarize summary summer summit
sums sunday superintendent superpower supervise supervisor supervisory supplemental supplementary supplier supply
support supportive sure surely surfaces surname surplus surprised surprises surprising surprisingly surrounding
surveying surveyor surveys survival survive sustain sustainability sustainable swap swiftly swim swing switch syllabus
symbols symposium synchronous synergy synopsis syntax synthetic systematic systematically systems tables tabletop
tablets tackle tactful tactical tactics tagged tagout tags tailor take takeaway taken takeoff talented talk tangible
tardiness targeted targeting targets tariff task taskforce taste taught taxonomy teach teacher teamed teammate
teamwork tech technical technically technician technological technologically technology techstack tedious
telecommunications telemarketing telemetry telephone telesales tell temp template temporarily temporary tenacity
tenancy tend tendency tender tenure terminals terms territory testbed testers testing textbook textile texts textual
than thank that the theaters theatre their them thematic theme themselves then theorem theoretical theory there
therefore thermal thermostat these thesis they theyre thick thin think third thirteen thirty this thorough thoroughly
those though thought thoughtful thousand thread three threshold thrive through throughout throughput throw thursday
tick ticketing tight timber timeframe timekeeping timeline timely timesheet timetable timezone timing tint title today
together toilets tokenizer told tomorrow tons too took tool toolbox toolchain toolkit toolset topic topical totally
touch touchpoints tough tourism tournament toward tower town townhall traceability track tractor trade trademark
tradeoff trader tradeshow traditional traditionally traffic trail trailblazing trailer trained trainee trainers traits
transact transaction transactional transcribe transcript transcription transcriptionist transferable transferred
transferring transform transformers translate translation translator transmit transparency transparent transportation
transported transporting trash travel treat tree trench trencher trending trends trial tribute trick tricky trigger
trim trip triple trolley troubleshoot troubleshot truck truckload true trust trustworthy try tubes tuesday tune
turbine turnaround turned turning turnover turns tutor tutorial twelve twenty twice two twofold tying typed typesetter
typical typically typing typist typography ubiquitous ultimate ultimately unaware unblock uncertain uncertainty
unclear uncomfortable uncommon undergo undergraduate underground underperform understand understood undertake
undertaken underwater underway underwriter underwriting unexpected unexpectedly unfamiliar unforeseen unify
uninterrupted uniquely united university unknown unless unlikely unload unnecessary unpaid unplanned unpredictable
unresolved unsolicited unsuccessful unsuccessfully unsure until unusual up upcoming updated updating upgrade
upholstered upholstery upkeep uploaded uploading uploads upon upper upsell upskill uptake uptime urged urgency url us
usability usable used useful useless userbase username users uses usher using usual usually utility utilize utter
vacancy vacation vacuum validate valley valuable valuation value valve vans variable variance variants variation
varied variety various varying vector vendor ventilation venture venues verbal verbally verify versatile versatility
versioned versioning versus very vesting viability viable videographer videography view viewers viewpoint vintage
virtualization visit visitor visualisation visualise visualization visualize visually vlog vocabulary vocational
voicemail voiceover volleyball voltage voluntary volunteer vouchers vulnerabilities wage wait waiter waitlist waitress
waitstaff wake walked walking walks walkthrough walls wanted wanting wants warehouse warned warning warranty washing
wasnt waste wastewater watch watchmaker waterfall waterproofing wave way weak weakness wearable weather webinar
websocket wednesday weekday weekly weeks welcome welder welding well went were western weve what whatever wheel when
whenever where whereas wherever whether which while whiteboard who whole wholesale wholesaler wholly whom whose why
wide widely widespread widget wildlife willing willingness win window winner wire wireframe wise wish with within
without withstand wonderful wondering wont wood wooden woodwork wording words work workable workaround workbook worker
workflow workforce workload workpiece workplace worksheet worksite workspace workstation worldwide worry worse worst
worth worthwhile worthy would wouldnt wpm wrap write writer written wrote yard year yearly yes yesterday yet yield you
youd youll your youre yourself youve zip zoning`.split(/\s+/),
  );

  /** More words Applitari knows, beside the English ones in `english-words.ts`. */

  /**
   * English words that are also common in Spanish, French, German, Portuguese, Italian, Dutch or another
   * language written in Latin letters. They show that a question is English only beside one that does.
   */
  const SHARED_WORDS = new Set(
    `a academic acquisition act actions active actual add admin administration administrative adopter agenda agriculture
airport alarm all also alternative alternatives am ambition an analyse analytics animals animate animation apart app
application applications apps april architect architecture archives area arena argument arguments arrive art article
articles arts as asap aspect aspects assume at attend attention attitude aud audience audio augment august auto avenue
award b ba bachelor background bad bag balance ball band bar base basis bay beach been beer begin bell benchmark
benchmarks best bi big bind bite blade block blog bolt bonus box brand brief budget bulletin bureau bus business
cabinet cable cache cad cafe call calm camera camp campus can cant cap capable car carbon cargo case cases catalogue
cause causes center central centre certain chair challenge champion chance chances change channel chat check chef
chocolate chore chose circuit civil client clients cloud co coach code collaboration collection college come comment
commerce commercial commission communication communications companys compare complete complex components composition
compositor computer computers concept concert conclusion conclusions conflict conservation consider console constant
construction contact contacts content contents context continue contract contribution control conversation cool
correct cost course courses cover create critique cuisine customer cv cycle dance dark data database date dates debate
december decide decisions define definition demo describe description design detail details diagnose dialogue
diffusion digital dimension dimensions diploma direct direction director directors discipline discussion discussions
distance distribution do document documents dollars domain dont door double download drag dream drive driver drives
drop durable e edit editor editorial effect effort efforts eg electric electronic element elements employer en end
engagement ensemble equivalent error errors etc eur euros even event events eventual exact excellence excellent
exception experiment expert experts exposition express extra fabrication facebook factor factors fair fall fare
fashion federal fiction figure figures file fill film films final finals finance finances find finger firm fix flash
flat fly focus football for formal format formation formats former formula forum foundation four fragment front full
fund game games gas gate gave gear general github gitlab gives glad global go golf grab grade grader gradient
graduation grand grant green gross guide had half hand handle handler handling hang happy hard has hashtag hat havent
he heavy held hello help hill hobby hold holding home homepage homes honor hose hotel hotels humor humour i idea ideal
ideas ie ignore im imagine impact impede importance important impossible impression in incident include independent
index individual industrial influence info information initiative innovation inspector instagram installation
installations installer instance institution instrument instruments integration intelligence intelligent intent
interim interior intern internal internet interview introduce introduction investor invite is iso issue item jack job
jobs joint joke journal journalist junior just keyboard kg kit lab label labor laptop large laser last late later
latte leader league lecture led legislative lens let letter letters level liaison licence lift line link linkedin
links list listen live local location locations long loop ma machine machines magazine mail main major majors makeup
mall management manager manual mark marked marketing master match material materials maximum mba me media member
mention menu merge message messages met metal mile miles million mind mine mini minimal minimum minute minutes mix
mobile model models modern morale motivation motor mover multi multiple multiples municipal museum music musical n
name navigation negative net network news nice no non normal not note notes notice novel november object observation
observe occasion occupation odd of office official ok okay on online open opening operation operator opinion option
options or oral order organisation organise organiser organize ours oven over pace page pages panel paper parallel
park parking part participant participants participation particular parts pass passion past patience payer pen pension
per percentage perfect performance periodic permanent permit persona personal personas personnel perspective phase
phrase phrases pilot pink place places plan planes planning plans plant plastic plate platform play plus podium point
points policies pollution popular portable portal portfolio position positions possible post postal posting power
practice pre precedent premium present presents press primer principal privacy problem procedure procure produce
product production profession professional professionals profit program programme programmer project promo promotion
prop proper proposal propose protection protein protocol prove province public publication publications pure
qualification question questions queue quiz quota quote racing ramp ran random range ranking rapid rare rate reading
real reality recent reconnaissance reduce refer reform region regional regions regular relation relevant remote
respect restaurant restaurants resume review risk river role roll rota route routes rural résumé résumés sale sales
salon salt same sand scale scenario scene schema school science sciences score search second section sector see sem
semester seminar send sender senior sense sent separate september series serve server session sessions set seven share
shop shopping show side signal signature silver similar simple sit site sites situation situations six size skills
skype slot smart so software solar sole solid solution solutions songs sorry sort source sources spare special
specialist specific spent sponsorship sport sports spot spring stadium staff stage stand standard start state station
stations stem stock stop store storm strict structure structures student studies studio style succession suit suite
sum superior suppose surface surprise survey symbol system table tablet tag talent tank tanker tape target tea team
teams technique techniques technologies temperatures ten tenant tens term terminal test tester tests text theater
ticket tickets tie tied tiktok till tills time timer times tip tips to toilet ton tone tools top total trace tradition
train trainer training trains trait tram transfer transformation transformer transmission transport trend trouble tube
twitter type types under unique unit units update updates upload urban urgent usa usage usd use user valet valid van
variant vary vehicle vehicles venue version versions vet via video videos villa virtual visa visas visual volume
voucher walk wall want warm was water we web website websites week weekend weekends west whatsapp will wind windows
won wonder word workshop workshops world yoga youtube zero zone zones zoo zoom`.split(/\s+/),
  );

  /** Tools, companies, places and languages that forms name. They don't show that a question is English. */
  const NAMES = new Set(
    `adp ai airflow amazon america amplitude amsterdam android angeles angular ansible anthropic api apis apple arabic
arcgis argo asana ashby atlanta austin australia austria autocad aws azure b2b b2c bamboohr bangalore barcelona bash
belgium berlin bigquery birmingham bitbucket blender boston bristol brussels c california canada cantonese canva cd
chatgpt chicago chinese ci circleci cisco claude cloudflare cobol confluence copenhagen copilot cpr crm css cursor
dallas danish datadog dbt delhi denmark denver devops diego django docker dotnet dublin dutch dynamics dynamodb
edinburgh elasticsearch england erp etl eu europe excel fastapi fhir figma finland finnish firebase flask flink
florida flutter france francisco french gcp german germany git github gitlab glasgow glassdoor gmail golang google gpa
grafana graphql greek greenhouse grpc gusto hadoop helm helsinki heroku hindi houston hr html hubspot hyderabad ide
illustrator indeed indesign india ios ireland istio it italian italy japanese java javascript jenkins jira jquery
kafka keras kingdom korean kotlin kpi kpis kubernetes langchain laravel leeds lever linux lisbon llm llms london
looker los macos madrid mailchimp manchester mandarin marketo matlab melbourne miami microsoft mixpanel mongodb mumbai
munich mysql nda netherlands netlify netsuite nextjs nginx nlp node nodejs norway norwegian numpy oauth okr okrs
ontario oop openai opentelemetry oracle oslo outlook pagerduty pandas pardot paris pdf perl philadelphia phoenix
photoshop php poland portland portugal portuguese postgres postgresql powerpoint powershell prague premiere prometheus
protobuf pune python pytorch qa quickbooks r rabbitmq rails react redis redshift redux rest retool revit roi ruby
russian rust saas salesforce san sap sas sass scala scikit scotland sdk sdks seattle segment selenium sentry seo
servicenow sharepoint shopify singapore slack snowflake solidworks spain spanish spark splunk spss sql sqlite sre
stata stockholm stripe svelte sweden swedish swift switzerland sydney tableau tailwind tally tensorflow terraform
texas tidb tokyo toronto trello turkish typescript ubuntu ui uk ukrainian unity unix usajobs ux vancouver vercel
vienna vietnamese vite vmware vue wales warsaw washington webpack wordpress workday xcode xero york zapier zealand
zendesk zurich`.split(/\s+/),
  );

  /** Ordinary as a whole, where one of the words isn't known by itself because it can ask something private. */
  const ORDINARY = words(
    "familiar with",
    "family name",
    "gradient descent",
    "(?:react|cloud) native",
    "single (?:page|sign)",
    "medical (?:devices?|software|coding|billing)",
    "hear (?:about|back|from|of)",
    "track record",
    "research papers?",
    "disaster recovery",
    "patient (?:care|records?)",
    "cross functional",
    "operating systems?",
    "community managers?",
    "legal (?:(?:first|middle|last|full) )?(?:names?|right)",
    "kinds? of",
    "(?:customer|food) service",
    "(?:good|great|right|strong|best) fit",
    "third part(?:y|ies)",
    "our (?:mission|vision)",
    "fast (?:growing|moving|paced)",
    "how fast",
    "see yourself",
    "american citizen",
    "working with children",
    "at heights?",
    "cold (?:calls?|calling|emails?)",
    "nursing (?:degree|licen[cs]e)",
    "account (?:executives?|managers?|management)",
    "(?:client|customer|business) relationships?",
    "(?:one|two|three|four|five|few) sentences?",
    "employment status",
    "(?:company|our|team|work) culture",
    "cis benchmarks?",
    "terms and conditions",
    "smoke tests?",
  );

  /** The questions a job form asks: which are the same one, and which Applitari won't touch. */

  const PRIVATE_QUESTION =
    "Applitari never saves or drafts answers to questions like this, so answer it on the form yourself.";

  const UNSURE_QUESTION =
    "Applitari can’t tell whether this asks something private, so say that it asks nothing private or answer it on the form.";

  /** Labels made only of `SHARED_WORDS` that are English as a whole. */
  const ENGLISH_PHRASES = words("cover letter", "full name", "last name", "start date", "^province$");
  const ORDINARY_ANYWHERE = new RegExp(ORDINARY, "g");

  /** Letters of other alphabets, and a few rare Latin ones, beside the plain letter each looks like. */
  const LOOK_ALIKES = new Map(
    [
      "аa вb еe кk мm нh оo рp сc тt уy хx ѕs іi јj ԁd һh ԛq ԝw ӏl",
      "αa βb εe ηn ιi κk νv οo ρp τt υu χx γy",
      "ıi ɑa ɡg",
    ]
      .join(" ")
      .split(" ")
      .map(([letter, plain]) => [letter, plain]),
  );

  const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu;

  /** Without what can't be seen, such as a soft hyphen in the middle of a word. */
  function withoutInvisible(text) {
    return text.replace(INVISIBLE, "").normalize("NFKC");
  }

  /** "r a c e" and "r.a.c.e" as "race", and "U.S." as "US". */
  function joinLetters(text) {
    return text
      .replace(/['’]/g, "")
      .replace(/(?<![\p{L}\p{N}])\p{L}(?:([^\p{L}\p{N}]{1,3})\p{L}(?:\1\p{L})+|\.\p{L})(?![\p{L}\p{N}])/gu, (letters) =>
        letters.replace(/[^\p{L}]/gu, ""),
      );
  }

  /**
   * One key for a question however it is typed: case, punctuation, "*" and "(required)" aside. A "+" or
   * "#" that ends a word is part of its name, so C, C++ and C# stay three questions.
   */
  function questionKey(text) {
    return withoutInvisible(text)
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
    // What can't be seen may be inside a word, or all that stands between two.
    return [text, text.replace(INVISIBLE, " ")].some((seen) => {
      // "License#" asks for a number here, where in a key "#" is the end of a name such as C#.
      const spelled = inPlainLetters(seen).replace(/\+/g, " plus ").replace(/#/g, " number ");
      return [spelled, splitFieldName(spelled), joinLetters(spelled)].some((asked) => {
        const key = questionKey(asked);
        return [...PRIVATE, ...PRIVATE_MONEY].some((pattern) => pattern.test(key));
      });
    });
  }

  /**
   * True for a question that isn't private but has a word Applitari doesn't know, or can't be told to be
   * English. `isPrivate` may have missed what it asks, so the person says whether it does. The name of the
   * `company` that asks is known, where it stands as a name.
   */
  function isUnsure(text, company = "") {
    if (isPrivate(text)) return false;
    if (/(?!\p{Script=Latin})\p{L}/u.test(withoutInvisible(text))) return true;
    const asked = wordsOf(withoutEmployer(withoutInvisible(text), withoutInvisible(company).trim())).join(" ");
    const left = asked.replace(ORDINARY_ANYWHERE, " ").split(" ").filter(Boolean);
    const english = left.some(isEnglish) || ENGLISH_PHRASES.test(asked) || ORDINARY.test(asked);
    return !english || !left.every(isKnown);
  }

  const isEnglish = (word) => [word, ...withoutEnding(word)].some((plain) => ENGLISH_WORDS.has(plain));

  /** After these a name would be what is asked about: "What is your Konfession?" */
  const ASKS_ABOUT = "(?:[Yy]ours?|[Yy]ou|[Mm]y|[Aa]n?|[Aa]ny|[Hh]ave)";
  const IN_A_NAME = new Set("your yours you my is are".split(" "));

  /** The question without the whole name of the employer that asks it. An employer chooses its own name. */
  function withoutEmployer(question, company) {
    if (!company || couldAsk(company)) return question;
    const name = company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const edge = String.raw`[\p{L}\p{M}\p{N}]`;
    return question.replace(
      new RegExp(String.raw`(?<!${edge})(?<!(?<!${edge})${ASKS_ABOUT}\P{L}+)${name}(?:['’]s)?(?!${edge})`, "gu"),
      " ",
    );
  }

  /** True for a name that could itself be what a question asks about, such as Konfession. */
  function couldAsk(company) {
    const asked = (text) => questionKey(joinLetters(inPlainLetters(text)));
    const name = asked(company).split(" ");
    const abroad = new Set(PRIVATE_ABROAD.map(asked));
    return (
      name.some((word) => abroad.has(word) || IN_A_NAME.has(word)) || name.every((word) => PRIVATE_AT_HOME.has(word))
    );
  }

  /** "2nd", "9am" and "50k" are numbers. */
  const isKnown = (word) =>
    isEnglish(word) ||
    [word, ...withoutEnding(word)].some((plain) => SHARED_WORDS.has(plain)) ||
    NAMES.has(word) ||
    /^\d+(?:st|nd|rd|th|am|pm|k)$/.test(word);

  /** What "teams", "matches", "studies", "asked", "using" and "planned" may be forms of. */
  function withoutEnding(word) {
    return [
      word.replace(/(?<=..[^s])s$/, ""),
      word.replace(/(?<=.(?:[sxzo]|ch|sh))es$/, ""),
      word.replace(/(?<=..)ie[sd]$/, "y"),
      word.replace(/(?<=..)(?:ed|ing)$/, ""),
      word.replace(/(?<=..)(?:ed|ing)$/, "e"),
      word.replace(/(?<=.)(\p{L})\1(?:ed|ing)$/u, "$1"),
    ];
  }

  /** A question's words, numbers and signs aside. A form field's name has its words run together. */
  function wordsOf(text) {
    const seen = withoutInvisible(text);
    const spaced = /\s/.test(seen.trim()) ? seen : splitFieldName(seen);
    return questionKey(joinLetters(spaced).replace(/[+#]/g, " "))
      .split(" ")
      .filter((word) => /\p{L}/u.test(word));
  }

  function inPlainLetters(text) {
    const plain = withoutInvisible(text).normalize("NFKD").replace(/\p{M}/gu, "");
    return plain.replace(/\p{L}/gu, (letter) => {
      const alike = LOOK_ALIKES.get(letter.toLowerCase());
      return alike === undefined ? letter : letter === letter.toLowerCase() ? alike : alike.toUpperCase();
    });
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
