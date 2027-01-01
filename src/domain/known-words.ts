/** More words Applitari knows, beside the English ones in `english-words.ts`. */

import { words } from "./private-questions";

/**
 * English words that are also common in Spanish, French, German, Portuguese, Italian, Dutch or another
 * language written in Latin letters. They show that a question is English only beside one that does.
 */
export const SHARED_WORDS = new Set(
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
export const NAMES = new Set(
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
export const ORDINARY = words(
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
