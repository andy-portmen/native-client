'use strict';

exports.version = '1.2.0';

exports.description = 'NodeJS Host by WebExtension.ORG for Browser Native Messaging';

// Structured product catalog used by the installer. Each entry pairs an
// extension ID (what is allowed to talk to the native host) with a
// human-readable label (what the installer displays).
//   chrome:  Chromium-based browsers (allowed_origins)
//   firefox: Firefox-based browsers  (allowed_extensions)
exports.products = {
  chrome: [
    {id: 'lmeddoobegbaiopohmpmmobpnpjifpii', name: 'Open in Firefox (Chrome)'},
    {id: 'mjoebkkejejidnkfdekpbooceogbapnf', name: 'Open in Edge (Chrome) [By @rynu.smith]'},
    {id: 'amojccmdnkdlcjcplmkijeenigbhfbpd', name: 'Open in Opera (Chrome)'},
    {id: 'looohpideggedchhpphemdmppnmdkgfd', name: 'Open in IE (Chrome) [By @rynu.smith]'},
    {id: 'jgpghknlbaljigdhcjimjnkkjniiipmm', name: 'Open in GIMP (Chrome)'},
    {id: 'bifmfjgpgndemajpeeoiopbeilbaifdo', name: 'External Application Button (Chrome)'},
    {id: 'ihpiinojhnfhpdmmacgmpoonphhimkaj', name: 'Open in VLC (Chrome)'},
    {id: 'gkmonffckeeffppchajngpdakfppalfo', name: 'Auto Shutdown (Chrome)'},
    {id: 'kjoabfljeghcinlpjhdbdfbcflapkccm', name: 'Tor Control (Chrome)'},
    {id: 'cehiomcamjpnfmemkmpjadaclohoibgo', name: 'Open in PDF viewer (Chrome)'},
    {id: 'nfpgfobeckckemhmggkdfjkjaiikadnd', name: 'Open in Yandex (Chrome)'},
    {id: 'bffjckjhidlcnenenacdahhpbacpgapo', name: 'Country Flags (Chrome)'},
    {id: 'eaicplkoeceoelookkiaeekhodehdhde', name: 'Easy Video Downloader (Chrome) [By @ray-lothian]'},
    {id: 'bhfenhhfpcpkknkahnlogooiodcofkjl', name: 'Open in Chromium (Chrome)'},
    {id: 'mgmnomlncpmfgelhofilonnecmbdaoia', name: 'Open in Brave (Chrome) [By @brian-girko]'},
    {id: 'oofmnabdpcibefadlibdpnnbglcehfpj', name: 'Email Client for Notmuch (Chrome) [By @InBasic]'},
    {id: 'inecincgpaamakbhlafbcofejlpopcga', name: 'Libre Email Client [By @brian-girko]'},
    {id: 'ndeildohebbhipmdpolodagmaneclobe', name: 'Libre VNC Client [By @brian-girko]'},
    {id: 'ajaoeooonjchiefggdfklepbgdoiplmm', name: 'Libre SSH Agent [By @brian-girko]'},
    {id: 'lhplfipknbnglagbgbfogdaihdcekfga', name: 'Open in Foxit Reader (Chrome) [By @lunu-bounir]'},
    {id: 'balknnpjeohaolphkfhghbaapifbokik', name: 'Open in Onion Browser (Chrome) [By @joue_quroi]'},
    {id: 'hhalgjmpmjelidhhjldondajffjbcmcg', name: 'Open in Firefox (Opera)'},
    {id: 'jjlkfjglmelpbkgfeebcdipalggpapag', name: 'Open in Edge (Opera)'},
    {id: 'bdlaolidgmapdilglbocpmbfipdpfjef', name: 'Open in Safari (Opera)'},
    {id: 'noedpljikmfalclpadmnjbabbignpfge', name: 'Open in IE (Opera)'},
    {id: 'gmdcejkkcimnbfmicdpohgicekomipde', name: 'Open in Chrome (Opera)'},
    {id: 'dilpigogejfnnahbbmnpjmccammdaiom', name: 'Open in Chromium (Opera)'},
    {id: 'jfpmkcifglhenaihlnefaccjbmcmbigf', name: 'Open in VLC (Opera)'},
    {id: 'cmjahocdpafkodabbojjaebogoigcipj', name: 'Open in GIMP (Opera)'},
    {id: 'dlobcokaeaiaihfebfhpdoongldphgkf', name: 'Open in Yandex (Opera)'},
    {id: 'fabccabfpmdadbhljpcmcbmepepfllnb', name: 'Media Converter (Opera) [By @InBasic]'},
    {id: 'enemdfoackoekaedijjmjlckkleokhih', name: 'External Application Button (Opera)'},
    {id: 'iajkcajifgglcaojccgiohphgjmoleia', name: 'Auto Shutdown (Opera)'},
    {id: 'ldoihpohemnbokndocafmiblepbjeacb', name: 'Open in Vivaldi (Opera)'},
    {id: 'emlgnifoahkaeocfmafkpnfbijoioefh', name: 'Open in Tor Browser (Opera)'},
    {id: 'cglibgbhfapdcidmcpnbbekdanacjgkf', name: 'Open in Pale Moon (Opera)'},
    {id: 'hedcbilfmphgkpnokgcflaljgpecagfd', name: 'Open in Waterfox (Opera)'},
    {id: 'knfbgpkbkfebddfbklfpgmdjgolnkkfl', name: 'Tor Control (Opera)'},
    {id: 'khgbdhkpcapllhgfekjegcinegfhjbmi', name: 'YVAD by (Opera) [By @InBasic]'},
    {id: 'honagjpkinogkppkapphkpdffnegagge', name: 'Open in PDF viewer (Opera)'},
    {id: 'ljealnphmlekclcdoeficainfegfjgkc', name: 'Country Flags (Opera)'},
    {id: 'babedbfkpnfmnopiagfocoelpfmpldkc', name: 'Edit with Photoshop (Opera) [By @ray-lothian]'},
    {id: 'cbdomccfnegbmmpfakfpnonihdnfmonn', name: 'Edit with Paint.Net (Opera) [By @ray-lothian]'},
    {id: 'ojmcfmboidiokgkgmilnmjnjkdbgakpn', name: 'Open in Sumatra (Opera)'},
    {id: 'ghnflaojldkldmjdiocenfmeonemoogb', name: 'Email Client for Notmuch (Opera) [By @InBasic]'},
    {id: 'ajgodcbbfnpdbopgmfcgdbfhabbnilbp', name: 'Open in Firefox (Edge)'},
    {id: 'eokgbaidifojhfknoiicmnffiaakelpm', name: 'Open in Opera (Edge)'},
    {id: 'ncemgeeikbbjoojolbihkpcoiomidhfi', name: 'Open in IE (Edge)'},
    {id: 'icfhhpfimihpdgglmdlnmpaadfeaacbk', name: 'External Application Button (Edge)'},
    {id: 'hjfcjapkfahlmlefedkkpbbkeddpnnlc', name: 'Open in VLC (Edge)'},
    {id: 'hkjcboammhlecfomgabecgoppnncbhjp', name: 'Open in Chrome (Edge)'},
    {id: 'ijhhpgjhnfoalaedkmgpbehokefplfni', name: 'Tor Control (Edge)'},
    {id: 'ciphgjdgpkhlngiadnpebblpcjcoabcp', name: 'Open in PDF viewer (Edge)'},
    {id: 'hmkmedgmocnmelekbdpogdpednpfjdne', name: 'Country Flags (Edge)'},
    {id: 'apldpaggahklckhcoaoifaolmifdnecg', name: 'Media Converter (Edge) [By @InBasic]'},
    {id: 'glpdecdihfbbffanidologialmmelioh', name: 'Libre Email Client (Edge) [By @brian-girko]'}
  ],
  firefox: [
    {id: '{b8fa78dd-dae1-4839-9d0e-ce5e213083ce}', name: 'Open in GIMP'},
    {id: '{5610edea-88c1-4370-b93d-86aa131971d1}', name: 'Open in IE'},
    {id: '{94782f74-1a58-4332-a803-00006221a9d0}', name: 'Open in Edge'},
    {id: '{3128fe8f-f039-42ea-8b12-126f78387074}', name: 'Open in Safari'},
    {id: '{8db82a75-48fd-452a-81cf-bd40b2e60dac}', name: 'Open in Opera'},
    {id: '{42dce5a2-467b-4d7b-ad11-50f4ab3d03cf}', name: 'Open in Yandex'},
    {id: '{086f665e-6a55-4107-9147-f9a14e72b137}', name: 'Open in Chrome'},
    {id: '{0bcb72f8-7da8-4071-905c-2de13f5aad3a}', name: 'Open in Vivaldi'},
    {id: '{15a602dd-abe0-4cff-875b-c5acd77727b6}', name: 'Open in Pale Moon'},
    {id: '{5cf4e3be-dd11-4589-befe-1b9e5037792b}', name: 'Open in Waterfox'},
    {id: '{9d3b260b-886d-4263-b9d6-81d756ee4929}', name: 'Open in Tor Browser'},
    {id: '{4d3bd246-4326-4ec1-bb49-a27cfd57ca08}', name: 'Open in Chromium'},
    {id: '{0ff128a1-c286-4e73-bffa-9ae879b244d5}', name: 'Media Converter [By @InBasic]'},
    {id: '{65b77238-bb05-470a-a445-ec0efe1d66c4}', name: 'External Application Button'},
    {id: '{6b954d17-d17c-4a19-8fe6-ee8052a562d6}', name: 'Open in VLC'},
    {id: '{9a71ec90-d0b6-44af-833f-efe418ff8454}', name: 'Auto Shutdown'},
    {id: '{f73df109-8fb4-453e-8373-f59e61ca4da3}', name: 'YVAD [By @InBasic]'},
    {id: '{d22a1484-dcef-44e9-ab52-80f0f4a331a3}', name: 'Tor Control'},
    {id: '{0d3afca0-aedf-491f-b0f9-9ffc22113ea8}', name: 'Open in PDF viewer'},
    {id: '{802a552e-13d1-4683-a40a-1e5325fba4bb}', name: 'Country Flags'},
    {id: '{3e8ae4b2-678d-4a63-8104-4d4d8d3b4f46}', name: 'Edit with Paint.Net [By @ray-lothian]'},
    {id: '{cd04e15e-6b23-4648-860d-0057602a5c2a}', name: 'Easy Video Downloader [By @ray-lothian]'},
    {id: '{8e409c88-e088-4ce8-8506-5a91e6c502a8}', name: 'Email Client for Notmuch [By @InBasic]'},
    {id: '{655859e0-3c86-43a1-9794-88721dacc481}', name: 'Open in Foxit Reader [By @lunu-bounir]'},
    {id: '{00186e07-f704-41ce-90aa-b09d4f49a7db}', name: 'Open in PDF-XChange Viewer [By @lunu-bounir]'},
    {id: '{c88f6be2-3757-446b-be27-27eedddbcae0}', name: 'Open in Brave [By @brian-girko]'},
    {id: '{73e2414b-dc86-4e63-8ac6-231e8efe870c}', name: 'Open in Sumatra'},
    {id: '{f3c1e0d5-4a2b-4e7f-8c6b-9f1e2d3a4b5c}', name: 'Open in Helium'}
  ]
};

// Backward-compatible ID arrays used when building the manifests and referenced
// by the extension documentation.
exports.ids = {
  chrome: exports.products.chrome.map(p => p.id),
  firefox: exports.products.firefox.map(p => p.id)
};
