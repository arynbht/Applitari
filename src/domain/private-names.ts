/**
 * Words an employer may be named after that ask something private when a question is built around
 * them. Such a name never makes a question ordinary. They aren't refused in a question: many mean
 * something harmless in another language.
 */

/** Private in one of the languages forms are written in. One of them in a name is enough. */
export const PRIVATE_ABROAD =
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
export const PRIVATE_AT_HOME = new Set(
  `addiction alcohol allergy ancestry belief beliefs believe body born brother cancer category child children class
color colour community condition conditions court crime daughter depression diet drug drugs family father friend
genes group health husband identity ill illness injury kid kids kin law medicine mother origin origins parent
parents partner party police record relationship relative relatives roots sickness sister smoke son status surgery
therapy tribe union vote voting weight wife`.split(/\s+/),
);
