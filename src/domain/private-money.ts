import { words } from "./private-questions";

const STATE = "(?:state|public|government|welfare|housing|unemployment|disability|child|sickness|incapacity|snap)";
const GETS = "(?:receiv(?:e|ed|ing)|claim(?:ed|ing)?|draw(?:ing)?)";

/** Bank details, and money someone lives on that isn't pay. Matched like `PRIVATE`. */
export const PRIVATE_MONEY = [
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
