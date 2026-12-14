// Grov region per landskod (IOC) för turneringar: används för att se om en spelare bytt världsdel inom tio dagar.
const R = {
  EU: 'ITA FRA GER ESP GBR SUI NED CZE POR AUT POL RUS ROU CRO SVK SWE FIN BIH BEL HUN BUL UKR SMR SLO GRE SRB DEN MON MKD AND LUX IRL MDA LTU GEO NOR EST LAT BLR CYP MLT MNE ALB ISL TUR',
  NA: 'USA CAN MEX DOM BER GLP PAN CRC JAM PUR ESA GUA BAH CUB HON',
  SA: 'BRA ARG COL ECU CHI URU PER BOL PAR VEN',
  AS: 'CHN JPN IND UZB KOR KAZ THA TPE VIE MAS SGP HKG PHI PAK INA',
  ME: 'QAT UAE BRN KSA IRI ISR EGY',
  OC: 'AUS NZL CAL',
  AF: 'MAR TUN RSA RWA CIV COD NGR KEN',
};
export const REGION = Object.fromEntries(Object.entries(R).flatMap(([r, s]) => s.split(' ').map(k => [k, r])));
