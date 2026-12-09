'use strict';

exports.description = 'NodeJS Host by WebExtension.ORG for Browser Native Messaging';

exports.ids = {
  chrome: [
    'lmeddoobegbaiopohmpmmobpnpjifpii', // Open in Firefox (Chrome)
    'mjoebkkejejidnkfdekpbooceogbapnf', // Open in Edge (Chrome) [By @rynu.smith]
    'amojccmdnkdlcjcplmkijeenigbhfbpd', // Open in Opera (Chrome)
    'looohpideggedchhpphemdmppnmdkgfd', // Open in IE (Chrome) [By @rynu.smith]
    'jgpghknlbaljigdhcjimjnkkjniiipmm', // Open in GIMP (Chrome)
    'bifmfjgpgndemajpeeoiopbeilbaifdo', // External Application Button (Chrome)
    'ihpiinojhnfhpdmmacgmpoonphhimkaj', // Open in VLC (Chrome)
    'gkmonffckeeffppchajngpdakfppalfo', // Auto Shutdown (Chrome)
    'kjoabfljeghcinlpjhdbdfbcflapkccm', // Tor Control (Chrome)
    'cehiomcamjpnfmemkmpjadaclohoibgo', // Open in PDF viewer (Chrome)
    'nfpgfobeckckemhmggkdfjkjaiikadnd', // Open in Yandex (Chrome)
    'bffjckjhidlcnenenacdahhpbacpgapo', // Country Flags (Chrome)
    'eaicplkoeceoelookkiaeekhodehdhde', // Easy Video Downloader (Chrome) [By @ray-lothian]
    'bhfenhhfpcpkknkahnlogooiodcofkjl', // Open in Chromium (Chrome)
    'mgmnomlncpmfgelhofilonnecmbdaoia', // Open in Brave (Chrome) [By @brian-girko]
    'oofmnabdpcibefadlibdpnnbglcehfpj', // Email Client for Notmuch (Chrome) [By @InBasic]
    'inecincgpaamakbhlafbcofejlpopcga', // Libre Email Client [By @brian-girko]
    'ndeildohebbhipmdpolodagmaneclobe', // Libre VNC Client [By @brian-girko]
    'lhplfipknbnglagbgbfogdaihdcekfga', // Open in Foxit Reader (Chrome) [By @lunu-bounir]
    'balknnpjeohaolphkfhghbaapifbokik', // Open in Onion Browser (Chrome) [By @joue_quroi]

    'hhalgjmpmjelidhhjldondajffjbcmcg', // Open in Firefox (Opera)
    'jjlkfjglmelpbkgfeebcdipalggpapag', // Open in Edge (Opera)
    'bdlaolidgmapdilglbocpmbfipdpfjef', // Open in Safari (Opera)
    'noedpljikmfalclpadmnjbabbignpfge', // Open in IE (Opera)
    'gmdcejkkcimnbfmicdpohgicekomipde', // Open in Chrome (Opera)
    'dilpigogejfnnahbbmnpjmccammdaiom', // Open in Chromium (Opera)
    'jfpmkcifglhenaihlnefaccjbmcmbigf', // Open in VLC (Opera)
    'cmjahocdpafkodabbojjaebogoigcipj', // Open in GIMP (Opera)
    'dlobcokaeaiaihfebfhpdoongldphgkf', // Open in Yandex (Opera)
    'fabccabfpmdadbhljpcmcbmepepfllnb', // Media Converter (Opera) [By @InBasic]
    'enemdfoackoekaedijjmjlckkleokhih', // External Application Button (Opera)
    'iajkcajifgglcaojccgiohphgjmoleia', // Auto Shutdown (Opera)
    'ldoihpohemnbokndocafmiblepbjeacb', // Open in Vivaldi (Opera)
    'emlgnifoahkaeocfmafkpnfbijoioefh', // Open in Tor Browser (Opera)
    'cglibgbhfapdcidmcpnbbekdanacjgkf', // Open in Pale Moon (Opera)
    'hedcbilfmphgkpnokgcflaljgpecagfd', // Open in Waterfox (Opera)
    'knfbgpkbkfebddfbklfpgmdjgolnkkfl', // Tor Control (Opera)
    'khgbdhkpcapllhgfekjegcinegfhjbmi', // YVAD by (Opera) [By @InBasic]
    'honagjpkinogkppkapphkpdffnegagge', // Open in PDF viewer (Opera)
    'ljealnphmlekclcdoeficainfegfjgkc', // Country Flags (Opera)
    'babedbfkpnfmnopiagfocoelpfmpldkc', // Edit with Photoshop (Opera) [By @ray-lothian]
    'cbdomccfnegbmmpfakfpnonihdnfmonn', // Edit with Paint.Net (Opera) [By @ray-lothian]
    'ojmcfmboidiokgkgmilnmjnjkdbgakpn', // Open in Sumatra (Opera)
    'ghnflaojldkldmjdiocenfmeonemoogb', // Email Client for Notmuch (Opera) [By @InBasic]

    'ajgodcbbfnpdbopgmfcgdbfhabbnilbp', // Open in Firefox (Edge)
    'eokgbaidifojhfknoiicmnffiaakelpm', // Open in Opera (Edge)
    'ncemgeeikbbjoojolbihkpcoiomidhfi', // Open in IE (Edge)
    'icfhhpfimihpdgglmdlnmpaadfeaacbk', // External Application Button (Edge)
    'hjfcjapkfahlmlefedkkpbbkeddpnnlc', // Open in VLC (Edge)
    'hkjcboammhlecfomgabecgoppnncbhjp', // Open in Chrome (Edge)
    'ijhhpgjhnfoalaedkmgpbehokefplfni', // Tor Control (Edge)
    'ciphgjdgpkhlngiadnpebblpcjcoabcp', // Open in PDF viewer (Edge)
    'hmkmedgmocnmelekbdpogdpednpfjdne', // Country Flags (Edge)
    'apldpaggahklckhcoaoifaolmifdnecg', // Media Converter (Edge) [By @InBasic]
    'glpdecdihfbbffanidologialmmelioh', // Libre Email Client (Edge) [By @brian-girko]
  ],
  firefox: [
    '{b8fa78dd-dae1-4839-9d0e-ce5e213083ce}', // Open in GIMP
    '{5610edea-88c1-4370-b93d-86aa131971d1}', // Open in IE
    '{94782f74-1a58-4332-a803-00006221a9d0}', // Open in Edge
    '{3128fe8f-f039-42ea-8b12-126f78387074}', // Open in Safari
    '{8db82a75-48fd-452a-81cf-bd40b2e60dac}', // Open in Opera
    '{42dce5a2-467b-4d7b-ad11-50f4ab3d03cf}', // Open in Yandex
    '{086f665e-6a55-4107-9147-f9a14e72b137}', // Open in Chrome
    '{0bcb72f8-7da8-4071-905c-2de13f5aad3a}', // Open in Vivaldi
    '{15a602dd-abe0-4cff-875b-c5acd77727b6}', // Open in Pale Moon
    '{5cf4e3be-dd11-4589-befe-1b9e5037792b}', // Open in Waterfox
    '{9d3b260b-886d-4263-b9d6-81d756ee4929}', // Open in Tor Browser
    '{4d3bd246-4326-4ec1-bb49-a27cfd57ca08}', // Open in Chromium
    '{0ff128a1-c286-4e73-bffa-9ae879b244d5}', // Media Converter [By @InBasic]
    '{65b77238-bb05-470a-a445-ec0efe1d66c4}', // External Application Button
    '{6b954d17-d17c-4a19-8fe6-ee8052a562d6}', // Open in VLC
    '{9a71ec90-d0b6-44af-833f-efe418ff8454}', // Auto Shutdown
    '{f73df109-8fb4-453e-8373-f59e61ca4da3}', // YVAD [By @InBasic]
    '{d22a1484-dcef-44e9-ab52-80f0f4a331a3}', // Tor Control
    '{0d3afca0-aedf-491f-b0f9-9ffc22113ea8}', // Open in PDF viewer
    '{802a552e-13d1-4683-a40a-1e5325fba4bb}', // Country Flags
    '{3e8ae4b2-678d-4a63-8104-4d4d8d3b4f46}', // Edit with Paint.Net [By @ray-lothian]
    '{cd04e15e-6b23-4648-860d-0057602a5c2a}', // Easy Video Downloader [By @ray-lothian]
    '{8e409c88-e088-4ce8-8506-5a91e6c502a8}', // Email Client for Notmuch [By @InBasic]
    '{655859e0-3c86-43a1-9794-88721dacc481}', // Open in Foxit Reader [By @lunu-bounir]
    '{00186e07-f704-41ce-90aa-b09d4f49a7db}', // Open in PDF-XChange Viewer [By @lunu-bounir]
    '{c88f6be2-3757-446b-be27-27eedddbcae0}', // Open in Brave [By @brian-girko]
    '{73e2414b-dc86-4e63-8ac6-231e8efe870c}', // Open in Sumatra
    '{f3c1e0d5-4a2b-4e7f-8c6b-9f1e2d3a4b5c}', // Open in Helium
  ]
};
