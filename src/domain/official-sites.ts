/** Job sites governments run themselves. They have no list the app may read, so the person looks there. */

export interface OfficialSite {
  name: string;
  /** What it has, said without its name. */
  what: string;
  url: string;
  countries: string[];
}

const EURES_COUNTRIES =
  "AT BE BG CH CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" ");

const SITES: OfficialSite[] = [
  {
    name: "State job banks",
    what: "The US Department of Labor’s list of every state’s own job bank",
    url: "https://www.careeronestop.org/JobSearch/FindJobs/state-job-banks.aspx",
    countries: ["US"],
  },
  {
    name: "USA.gov",
    what: "How to find jobs with a state or the federal government",
    url: "https://www.usa.gov/job-help",
    countries: ["US"],
  },
  {
    name: "Find a job",
    what: "The UK government’s site, for England, Scotland and Wales",
    url: "https://www.gov.uk/find-a-job",
    countries: ["GB"],
  },
  {
    name: "JobsIreland",
    what: "Ireland’s public employment service",
    url: "https://jobsireland.ie",
    countries: ["IE"],
  },
  {
    name: "Job Bank",
    what: "The Government of Canada’s site",
    url: "https://www.jobbank.gc.ca/home",
    countries: ["CA"],
  },
  {
    name: "Workforce Australia",
    what: "The Australian Government’s site",
    url: "https://www.workforceaustralia.gov.au/individuals/jobs",
    countries: ["AU"],
  },
  {
    name: "National Career Service",
    what: "The site of India’s Ministry of Labour and Employment",
    url: "https://www.ncs.gov.in",
    countries: ["IN"],
  },
  {
    name: "EURES",
    what: "Jobs from the employment services of 31 countries in Europe",
    url: "https://europa.eu/eures/portal/",
    countries: EURES_COUNTRIES,
  },
];

/** The official sites for a country, and those for the others. */
export function officialSites(country: string): { own: OfficialSite[]; others: OfficialSite[] } {
  const isOwn = (site: OfficialSite) => site.countries.includes(country);
  return { own: SITES.filter(isOwn), others: SITES.filter((site) => !isOwn(site)) };
}
