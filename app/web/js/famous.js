// Well-known places in big cities, so the zoomed-out world has something to tap. Each row is
// [lat, lon, {wiki language: [article title, page id]}], from Wikipedia. The story text is fetched live.
const ROWS = [
  [40.68917,-74.04444,{"en":["Statue of Liberty",28617],"ja":["自由の女神像 (ニューヨーク)",153269],"es":["Estatua de la Libertad",37801],"pt":["Estátua da Liberdade",41432],"fr":["Statue de la Liberté",29258]}],
  [48.85822,2.2945,{"en":["Eiffel Tower",9232],"ja":["エッフェル塔",15095],"es":["Torre Eiffel",7635],"pt":["Torre Eiffel",8338],"fr":["Tour Eiffel",1359783]}],
  [27.175,78.0419,{"en":["Taj Mahal",82976],"ja":["タージ・マハル",95883],"es":["Taj Mahal",51135],"pt":["Taj Mahal",40316],"fr":["Taj Mahal",17076]}],
  [-33.85681,151.21514,{"en":["Sydney Opera House",28222],"ja":["シドニー・オペラハウス",539750],"es":["Ópera de Sídney",61215],"pt":["Ópera de Sydney",186775],"fr":["Opéra de Sydney",118238]}],
  [-22.95194,-43.21056,{"en":["Christ the Redeemer (statue)",849683],"ja":["コルコバードのキリスト像",1074773],"es":["Cristo Redentor",363213],"pt":["Cristo Redentor",41832],"fr":["Statue du Christ Rédempteur",895817]}],
  [29.97611,31.13278,{"en":["Giza pyramid complex",1979299],"ja":["三大ピラミッド",457409],"es":["Necrópolis de Guiza",191345],"fr":["Pyramides de Gizeh",648910]}],
  [35.71472,139.79675,{"en":["Sensō-ji",871044],"ja":["浅草寺",25360],"es":["Sensō-ji",7507848],"pt":["Templo Sensoji",6130482],"fr":["Sensō-ji",840148]}],
  [39.91583,116.39083,{"en":["Forbidden City",69123],"ja":["紫禁城",120135],"es":["Ciudad Prohibida",112940],"pt":["Cidade Proibida",114620],"fr":["Cité interdite",42894]}],
  [-33.96218,18.40988,{"en":["Table Mountain",88611],"ja":["テーブルマウンテン (南アフリカ)",1515608],"es":["Montaña de la Mesa",3101848],"pt":["Montanha da Mesa",3373499],"fr":["Montagne de la Table",994742]}],
  [37.81972,-122.47861,{"en":["Golden Gate Bridge",12103],"ja":["ゴールデン・ゲート・ブリッジ",268897],"es":["Puente Golden Gate",112957],"pt":["Ponte Golden Gate",91605],"fr":["Pont du Golden Gate",40490]}],
  [41.8903,12.4922,{"en":["Colosseum",49603],"ja":["コロッセオ",66514],"es":["Coliseo",108670],"pt":["Coliseu",41427],"fr":["Colisée",24023]}],
  [-13.16333,-72.54556,{"en":["Machu Picchu",80019],"ja":["マチュ・ピチュ",16992],"es":["Machu Picchu",12974],"pt":["Machu Picchu",63672],"fr":["Machu Picchu",63573]}],
  [43.64256,-79.38708,{"en":["CN Tower",6112],"ja":["CNタワー",192848],"es":["CN Tower",237550],"pt":["Torre CN",59263],"fr":["Tour CN",53942]}],
  [25.1972,55.2742,{"en":["Burj Khalifa",794957],"ja":["ブルジュ・ハリファ",436036],"es":["Burj Khalifa",120363],"pt":["Burj Khalifa",92708],"fr":["Burj Khalifa",275588]}],
  [19.43278,-99.13306,{"en":["Zócalo",1566846],"ja":["ソカロ",4134132],"es":["Plaza de la Constitución (Ciudad de México)",212947],"pt":["Praça da Constituição (Cidade do México)",486306],"fr":["Place de la Constitution (Mexico)",516682]}],
  [41.00833,28.98,{"en":["Hagia Sophia",42764],"ja":["アヤソフィア",46618],"es":["Santa Sofía",19571],"pt":["Santa Sofia",43262],"fr":["Sainte-Sophie (Constantinople)",62542]}],
  [-34.60361,-58.38167,{"en":["Obelisco de Buenos Aires",718254],"es":["Obelisco de Buenos Aires",375864],"pt":["Obelisco de Buenos Aires",1788301],"fr":["Obélisque de Buenos Aires",1070872]}],
  [13.74361,100.48889,{"en":["Wat Arun",1738357],"ja":["ワット・アルンラーチャワラーラーム",430868],"es":["Wat Arun",706595],"pt":["Wat Arun",3775918],"fr":["Wat Arun",995650]}],
  [-1.28861,36.82306,{"en":["Kenyatta International Convention Centre",1100777],"ja":["ケニヤッタ国際会議場",1759903],"es":["Kenyatta International Conference Centre",6354332],"fr":["Centre international de conférence Kenyatta",7021194]}],
  [18.92198,72.83466,{"en":["Gateway of India",494788],"ja":["インド門 (ムンバイ)",2848169],"es":["Puerta de la India (Bombay)",5589574],"pt":["Portal da Índia",4631926],"fr":["Porte de l'Inde (Bombay)",286821]}],
  [37.57988,126.9768,{"en":["Gyeongbokgung",599683],"ja":["景福宮",442364],"es":["Gyeongbokgung",590741],"pt":["Gyeongbokgung",4306713],"fr":["Gyeongbokgung",5353635]}],
  [49.3,-123.14,{"en":["Stanley Park",292741],"ja":["スタンレーパーク",457916],"es":["Parque Stanley",1727499],"pt":["Parque Stanley",1689581],"fr":["Parc Stanley",357372]}],
  [51.5007,-0.1245,{"en":["Big Ben",7290308],"ja":["ビッグ・ベン",75323],"es":["Big Ben",201094],"pt":["Big Ben",40977],"fr":["Big Ben",183064]}],
  [41.40369,2.17433,{"en":["Sagrada Família",59545],"ja":["サグラダ・ファミリア",423482],"es":["Templo Expiatorio de la Sagrada Familia",19140],"pt":["Templo Expiatório da Sagrada Família",121216],"fr":["Sagrada Família",56154]}],
  [52.5163,13.3777,{"en":["Brandenburg Gate",156604],"ja":["ブランデンブルク門",203305],"es":["Puerta de Brandeburgo",280623],"pt":["Portão de Brandemburgo",414373],"fr":["Porte de Brandebourg",86721]}],
  [37.97167,23.72611,{"en":["Acropolis of Athens",2076],"ja":["アテナイのアクロポリス",2229994],"es":["Acrópolis de Atenas",7531],"pt":["Acrópole de Atenas",455895],"fr":["Acropole d'Athènes",1596607]}],
  [31.62583,-7.98944,{"en":["Jemaa el-Fnaa",1391413],"ja":["ジャマ・エル・フナ広場",1584413],"es":["Plaza de Yamaa el Fna",560134],"pt":["Jemaa el-Fna",2117740],"fr":["Place Jemaa el-Fna",370702]}],
  [-23.5611,-46.6558,{"en":["São Paulo Museum of Art",650105],"ja":["サンパウロ美術館",85579],"es":["Museo de Arte de São Paulo",1006082],"pt":["Museu de Arte de São Paulo",17765],"fr":["Musée d'art de São Paulo",3098302]}],
  [1.28681,103.8545,{"en":["Merlion",1140286],"ja":["マーライオン",202527],"es":["Merlión",2539611],"pt":["Merlion",5622812],"fr":["Merlion",1441015]}],
  [34.13406,-118.32159,{"en":["Hollywood Sign",1423694],"ja":["ハリウッドサイン",2401722],"es":["Hollywood Sign",512660],"pt":["Letreiro de Hollywood",840328],"fr":["Panneau Hollywood",760042]}],
];

/** the list for one Wikipedia language, shaped like the stories found nearby; English where there is no article */
export function famous(wl) {
  return ROWS.map(([lat, lon, names]) => {
    const lang = names[wl] ? wl : 'en', [title, page] = names[lang];
    return { id: `${lang}:${page}`, title, lang, lat, lon };
  });
}
