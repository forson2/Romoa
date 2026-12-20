// Countries and currencies of the world, built into the app so they work offline.

/** ISO country code → [country name, currency code]. */
const COUNTRY_ROWS = `
AD Andorra EUR|AE United Arab Emirates AED|AF Afghanistan AFN|AG Antigua and Barbuda XCD|AL Albania ALL|AM Armenia AMD|AO Angola AOA|
AR Argentina ARS|AT Austria EUR|AU Australia AUD|AW Aruba AWG|AZ Azerbaijan AZN|BA Bosnia and Herzegovina BAM|BB Barbados BBD|
BD Bangladesh BDT|BE Belgium EUR|BF Burkina Faso XOF|BG Bulgaria EUR|BH Bahrain BHD|BI Burundi BIF|BJ Benin XOF|BM Bermuda BMD|
BN Brunei BND|BO Bolivia BOB|BR Brazil BRL|BS Bahamas BSD|BT Bhutan BTN|BW Botswana BWP|BY Belarus BYN|BZ Belize BZD|CA Canada CAD|
CD DR Congo CDF|CF Central African Republic XAF|CG Congo XAF|CH Switzerland CHF|CI Côte d'Ivoire XOF|CL Chile CLP|CM Cameroon XAF|
CN China CNY|CO Colombia COP|CR Costa Rica CRC|CU Cuba CUP|CV Cape Verde CVE|CW Curaçao ANG|CY Cyprus EUR|CZ Czechia CZK|DE Germany EUR|
DJ Djibouti DJF|DK Denmark DKK|DM Dominica XCD|DO Dominican Republic DOP|DZ Algeria DZD|EC Ecuador USD|EE Estonia EUR|EG Egypt EGP|
ER Eritrea ERN|ES Spain EUR|ET Ethiopia ETB|FI Finland EUR|FJ Fiji FJD|FR France EUR|GA Gabon XAF|GB United Kingdom GBP|GD Grenada XCD|
GE Georgia GEL|GH Ghana GHS|GM Gambia GMD|GN Guinea GNF|GQ Equatorial Guinea XAF|GR Greece EUR|GT Guatemala GTQ|GW Guinea-Bissau XOF|
GY Guyana GYD|HK Hong Kong HKD|HN Honduras HNL|HR Croatia EUR|HT Haiti HTG|HU Hungary HUF|ID Indonesia IDR|IE Ireland EUR|IL Israel ILS|
IN India INR|IQ Iraq IQD|IR Iran IRR|IS Iceland ISK|IT Italy EUR|JM Jamaica JMD|JO Jordan JOD|JP Japan JPY|KE Kenya KES|KG Kyrgyzstan KGS|
KH Cambodia KHR|KM Comoros KMF|KN Saint Kitts and Nevis XCD|KR South Korea KRW|KW Kuwait KWD|KY Cayman Islands KYD|KZ Kazakhstan KZT|
LA Laos LAK|LB Lebanon LBP|LC Saint Lucia XCD|LI Liechtenstein CHF|LK Sri Lanka LKR|LR Liberia LRD|LS Lesotho LSL|LT Lithuania EUR|
LU Luxembourg EUR|LV Latvia EUR|LY Libya LYD|MA Morocco MAD|MC Monaco EUR|MD Moldova MDL|ME Montenegro EUR|MG Madagascar MGA|
MK North Macedonia MKD|ML Mali XOF|MM Myanmar MMK|MN Mongolia MNT|MO Macau MOP|MR Mauritania MRU|MT Malta EUR|MU Mauritius MUR|
MV Maldives MVR|MW Malawi MWK|MX Mexico MXN|MY Malaysia MYR|MZ Mozambique MZN|NA Namibia NAD|NE Niger XOF|NG Nigeria NGN|NI Nicaragua NIO|
NL Netherlands EUR|NO Norway NOK|NP Nepal NPR|NZ New Zealand NZD|OM Oman OMR|PA Panama PAB|PE Peru PEN|PF French Polynesia XPF|
PG Papua New Guinea PGK|PH Philippines PHP|PK Pakistan PKR|PL Poland PLN|PR Puerto Rico USD|PS Palestine ILS|PT Portugal EUR|PY Paraguay PYG|
QA Qatar QAR|RO Romania RON|RS Serbia RSD|RU Russia RUB|RW Rwanda RWF|SA Saudi Arabia SAR|SB Solomon Islands SBD|SC Seychelles SCR|
SD Sudan SDG|SE Sweden SEK|SG Singapore SGD|SI Slovenia EUR|SK Slovakia EUR|SL Sierra Leone SLE|SM San Marino EUR|SN Senegal XOF|
SO Somalia SOS|SR Suriname SRD|SS South Sudan SSP|ST São Tomé and Príncipe STN|SV El Salvador USD|SY Syria SYP|SZ Eswatini SZL|
TD Chad XAF|TG Togo XOF|TH Thailand THB|TJ Tajikistan TJS|TL Timor-Leste USD|TM Turkmenistan TMT|TN Tunisia TND|TO Tonga TOP|
TR Türkiye TRY|TT Trinidad and Tobago TTD|TW Taiwan TWD|TZ Tanzania TZS|UA Ukraine UAH|UG Uganda UGX|US United States USD|
UY Uruguay UYU|UZ Uzbekistan UZS|VA Vatican City EUR|VC Saint Vincent XCD|VE Venezuela VES|VN Vietnam VND|VU Vanuatu VUV|WS Samoa WST|
XK Kosovo EUR|YE Yemen YER|ZA South Africa ZAR|ZM Zambia ZMW|ZW Zimbabwe ZWG`;

/** Currency code → [name, country code for its flag]. */
const CURRENCY_ROWS = `
USD US dollar US|EUR Euro EU|GBP British pound GB|JPY Japanese yen JP|CNY Chinese yuan CN|CHF Swiss franc CH|CAD Canadian dollar CA|
AUD Australian dollar AU|NZD New Zealand dollar NZ|KES Kenyan shilling KE|TZS Tanzanian shilling TZ|UGX Ugandan shilling UG|
RWF Rwandan franc RW|BIF Burundian franc BI|ETB Ethiopian birr ET|SOS Somali shilling SO|DJF Djiboutian franc DJ|SSP South Sudanese pound SS|
SDG Sudanese pound SD|ZAR South African rand ZA|NAD Namibian dollar NA|BWP Botswana pula BW|ZMW Zambian kwacha ZM|MWK Malawian kwacha MW|
MZN Mozambican metical MZ|ZWG Zimbabwe gold ZW|LSL Lesotho loti LS|SZL Eswatini lilangeni SZ|MGA Malagasy ariary MG|MUR Mauritian rupee MU|
SCR Seychelles rupee SC|KMF Comorian franc KM|AOA Angolan kwanza AO|CDF Congolese franc CD|XAF Central African CFA franc CM|
XOF West African CFA franc SN|NGN Nigerian naira NG|GHS Ghanaian cedi GH|GMD Gambian dalasi GM|GNF Guinean franc GN|LRD Liberian dollar LR|
SLE Sierra Leonean leone SL|CVE Cape Verdean escudo CV|STN São Tomé dobra ST|MRU Mauritanian ouguiya MR|MAD Moroccan dirham MA|
DZD Algerian dinar DZ|TND Tunisian dinar TN|LYD Libyan dinar LY|EGP Egyptian pound EG|ERN Eritrean nakfa ER|AED UAE dirham AE|
SAR Saudi riyal SA|QAR Qatari riyal QA|KWD Kuwaiti dinar KW|BHD Bahraini dinar BH|OMR Omani rial OM|JOD Jordanian dinar JO|
ILS Israeli shekel IL|LBP Lebanese pound LB|SYP Syrian pound SY|IQD Iraqi dinar IQ|IRR Iranian rial IR|YER Yemeni rial YE|TRY Turkish lira TR|
GEL Georgian lari GE|AMD Armenian dram AM|AZN Azerbaijani manat AZ|KZT Kazakh tenge KZ|UZS Uzbek som UZ|KGS Kyrgyz som KG|
TJS Tajik somoni TJ|TMT Turkmen manat TM|AFN Afghan afghani AF|PKR Pakistani rupee PK|INR Indian rupee IN|NPR Nepalese rupee NP|
BTN Bhutanese ngultrum BT|BDT Bangladeshi taka BD|LKR Sri Lankan rupee LK|MVR Maldivian rufiyaa MV|MMK Myanmar kyat MM|THB Thai baht TH|
LAK Lao kip LA|KHR Cambodian riel KH|VND Vietnamese dong VN|MYR Malaysian ringgit MY|SGD Singapore dollar SG|BND Brunei dollar BN|
IDR Indonesian rupiah ID|PHP Philippine peso PH|HKD Hong Kong dollar HK|MOP Macanese pataca MO|TWD Taiwan dollar TW|KRW South Korean won KR|
MNT Mongolian tögrög MN|FJD Fijian dollar FJ|PGK Papua New Guinean kina PG|SBD Solomon Islands dollar SB|VUV Vanuatu vatu VU|
WST Samoan tālā WS|TOP Tongan paʻanga TO|XPF CFP franc PF|NOK Norwegian krone NO|SEK Swedish krona SE|DKK Danish krone DK|
ISK Icelandic króna IS|PLN Polish złoty PL|CZK Czech koruna CZ|HUF Hungarian forint HU|RON Romanian leu RO|BGN Bulgarian lev BG|
RSD Serbian dinar RS|BAM Bosnian mark BA|MKD Macedonian denar MK|ALL Albanian lek AL|MDL Moldovan leu MD|UAH Ukrainian hryvnia UA|
BYN Belarusian ruble BY|RUB Russian ruble RU|MXN Mexican peso MX|GTQ Guatemalan quetzal GT|BZD Belize dollar BZ|HNL Honduran lempira HN|
NIO Nicaraguan córdoba NI|CRC Costa Rican colón CR|PAB Panamanian balboa PA|CUP Cuban peso CU|DOP Dominican peso DO|HTG Haitian gourde HT|
JMD Jamaican dollar JM|BSD Bahamian dollar BS|BBD Barbadian dollar BB|TTD Trinidad dollar TT|XCD East Caribbean dollar LC|AWG Aruban florin AW|
ANG Netherlands Antillean guilder CW|KYD Cayman Islands dollar KY|BMD Bermudian dollar BM|COP Colombian peso CO|VES Venezuelan bolívar VE|
GYD Guyanese dollar GY|SRD Surinamese dollar SR|BRL Brazilian real BR|PEN Peruvian sol PE|BOB Bolivian boliviano BO|CLP Chilean peso CL|
ARS Argentine peso AR|PYG Paraguayan guaraní PY|UYU Uruguayan peso UY`;

export interface Country {
  code: string;
  name: string;
  currency: string;
}
export interface Currency {
  code: string;
  name: string;
  flag: string;
}

/** 🇰🇪 from "KE". */
export const flagOf = (cc: string) =>
  /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🏳️';

export const COUNTRIES: Country[] = COUNTRY_ROWS.split('|')
  .map((r) => r.trim())
  .filter(Boolean)
  .map((r) => {
    const parts = r.split(' ');
    return { code: parts[0], name: parts.slice(1, -1).join(' '), currency: parts[parts.length - 1] };
  });

export const CURRENCIES: Currency[] = CURRENCY_ROWS.split('|')
  .map((r) => r.trim())
  .filter(Boolean)
  .map((r) => {
    const parts = r.split(' ');
    return { code: parts[0], name: parts.slice(1, -1).join(' '), flag: flagOf(parts[parts.length - 1]) };
  });

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
const BY_NAME = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c]));
// Other names people (and phones) use.
for (const [alias, code] of [
  ['turkey', 'TR'],
  ['usa', 'US'],
  ['united states of america', 'US'],
  ['uk', 'GB'],
  ['great britain', 'GB'],
  ['england', 'GB'],
  ['ivory coast', 'CI'],
  ['czech republic', 'CZ'],
  ['uae', 'AE'],
  ['democratic republic of the congo', 'CD'],
  ['korea', 'KR'],
  ['viet nam', 'VN'],
  ['swaziland', 'SZ'],
] as const)
  BY_NAME.set(alias, BY_CODE.get(code) as Country);

export const countryByCode = (code: string | null | undefined) => (code ? BY_CODE.get(code.toUpperCase()) : undefined);
export const countryByName = (name: string | null | undefined) => (name ? BY_NAME.get(name.trim().toLowerCase()) : undefined);
export const currencyInfo = (code: string) => CURRENCIES.find((c) => c.code === code);

// Continents, for Explore's "Where".
export type Continent = 'Africa' | 'Europe' | 'Asia' | 'Middle East' | 'North America' | 'Central America & Caribbean' | 'South America' | 'Oceania';
const CONTINENT_ROWS: Record<Continent, string> = {
  Africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW',
  Europe: 'AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK TR GE AM AZ',
  Asia: 'AF BD BN BT CN HK ID IN JP KG KH KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TJ TL TM TW UZ VN',
  'Middle East': 'AE BH IL IQ IR JO KW LB OM PS QA SA SY YE',
  'North America': 'CA US MX BM',
  'Central America & Caribbean': 'AG AW BB BS BZ CR CU CW DM DO GD GT HN HT JM KN KY LC NI PA PR SV TT VC',
  'South America': 'AR BO BR CL CO EC GY PE PY SR UY VE',
  Oceania: 'AU FJ NZ PF PG SB TO VU WS',
};
const CONTINENT_BY_CODE = new Map<string, Continent>(
  (Object.entries(CONTINENT_ROWS) as [Continent, string][]).flatMap(([c, codes]) => codes.split(' ').map((code) => [code, c] as const)),
);
export const CONTINENTS = Object.keys(CONTINENT_ROWS) as Continent[];
/** Continent of a country name, like "Kenya" → "Africa". */
export const continentOf = (countryName: string | null | undefined): Continent | 'Other' => {
  const c = countryByName(countryName);
  return (c && CONTINENT_BY_CODE.get(c.code)) || 'Other';
};
