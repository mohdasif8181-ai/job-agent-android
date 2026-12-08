/* Gulf essentials — general guidance only. Rules change often: always verify on the official sites listed. */
window.GULF_CHECKLIST = (function () {
  var india = [
    'Passport valid for at least 6 months beyond travel (more is safer), with blank pages',
    'Signed offer letter / employment contract — read salary, hours, leave, housing and end-of-service terms',
    'Never pay a recruitment or visa "fee" to an unknown agent; use only MEA-registered recruiting agents (check on emigrate.gov.in)',
    'eMigrate: if your passport is ECR, emigration clearance is needed; ECNR holders should still check current rules on emigrate.gov.in',
    'Degree / diploma attestation (state verification → MEA attestation/apostille → embassy, as required by the country)',
    'Experience letters and relevant certificates (e.g. HSE / NEBOSH, IOSH) — keep originals and attested copies if the employer asks',
    'Police Clearance Certificate (PCC) from Passport Seva, if the employer or visa requires it',
    'Pre-departure medical at an approved centre (GCC medical booking is commonly done via Wafid/GAMCA — check which applies)',
    'Passport-size photos with white background (check size rules for the visa)',
    'Copies of all documents in your phone + email, and printed copies',
    'Register on MADAD (madad.gov.in) and note the Indian Embassy helpline for the country'
  ];
  function c(name, idCard, extra, links) { return { name: name, items: india.concat(extra).concat(['Residence ID after arrival: ' + idCard]), links: links }; }
  return {
    note: 'General checklist only, not legal advice. Visa and attestation rules change often — verify every item on the official government sites below and with your employer before paying anything or travelling.',
    common: [
      ['India eMigrate (recruiting agents, emigration)', 'https://emigrate.gov.in'],
      ['Passport Seva (PCC)', 'https://www.passportindia.gov.in'],
      ['MEA attestation / apostille', 'https://www.mea.gov.in/apostille.htm'],
      ['MADAD (help for Indians abroad)', 'https://madad.gov.in']
    ],
    countries: {
      UAE: c('UAE', 'Emirates ID (biometrics usually done in the UAE)', [
        'Entry permit / employment visa issued by the employer',
        'Medical fitness test is usually done after arrival in the UAE (confirm with employer)',
        'Degree attestation by UAE Embassy in India and then MOFA UAE, if your role or visa needs it'
      ], [['ICP UAE (visas, Emirates ID)', 'https://icp.gov.ae'], ['MOHRE (labour contracts)', 'https://www.mohre.gov.ae']]),
      Saudi: c('Saudi Arabia', 'Iqama (resident permit)', [
        'Work visa stamping (commonly through the Saudi visa centre / VFS Tasheel in India — confirm current process)',
        'Professional accreditation may be required for engineering and some technical roles — check with employer',
        'Degree attestation by Saudi Embassy / Saudi Cultural Mission if required'
      ], [['Saudi MOFA visa portal', 'https://visa.mofa.gov.sa'], ['Qiwa (labour contracts)', 'https://qiwa.sa']]),
      Qatar: c('Qatar', 'QID (Qatar ID)', [
        'Qatar Visa Centre (QVC) in India for medical, biometrics and contract signing, where applicable',
        'Degree attestation by Qatar Embassy and MOFA Qatar if required for your role'
      ], [['Qatar MOI portal', 'https://portal.moi.gov.qa'], ['Qatar Visa Centre', 'https://www.qatarvisacenter.com']]),
      Kuwait: c('Kuwait', 'Civil ID', [
        'Work permit and entry visa arranged by the employer',
        'Degree attestation (Kuwait is strict for some job titles and professions — confirm early)',
        'Medical in India and again in Kuwait, as required'
      ], [['Kuwait MOI', 'https://www.moi.gov.kw'], ['Kuwait Public Authority for Manpower', 'https://www.manpower.gov.kw']]),
      Oman: c('Oman', 'Resident Card', [
        'Employment visa arranged by the employer',
        'Medical test as required (pre-departure and/or in Oman)',
        'Degree attestation if your role requires it'
      ], [['Royal Oman Police (visas)', 'https://www.rop.gov.om'], ['Oman Ministry of Labour', 'https://www.mol.gov.om']]),
      Bahrain: c('Bahrain', 'CPR card', [
        'Work permit arranged by the employer (via LMRA)',
        'Medical test as required',
        'Degree attestation if your role requires it'
      ], [['Bahrain eVisa / NPRA', 'https://www.evisa.gov.bh'], ['LMRA Bahrain', 'https://www.lmra.gov.bh']])
    }
  };
})();
