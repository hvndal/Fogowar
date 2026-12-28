import json
L = {}
def loc(code, name, subtitle, keywords, promo, description):
    L[code] = dict(name=name, subtitle=subtitle, keywords=keywords, promo=promo, description=description.strip())

loc("en-US", "Mosswalk: Fog Walking Map", "Explore and uncover your city",
 "run,bike,hike,travel,tracker,gps,pixel,adventure,discover,neighborhood,visited,places,world,war",
 "The whole world starts under soft pixel clouds. Walk, run or cycle and watch your streets appear. No ads, no accounts.",
 """
The whole world starts under cloud. It clears where you walk, run or cycle.

Mosswalk is a map first: the real world in bright pixel art, with your own explored ground filling in as you go.

WHAT YOU CAN DO
• Clear the clouds street by street, anywhere in the world
• Keep recording with your iPhone locked in your pocket
• Leave car and bus rides out: motion sensing is there so your own travel counts
• Read short stories from Wikipedia about places around you, and stamp the ones you reach
• Drop private pins with a note
• Find campfires where you spend your time
• Take on one weekly quest
• Dress your pixel explorer and pick a dog, cat or raccoon
• Share a postcard of your map, with home and private places left out

YOURS
• No ads and no accounts
• Your walks stay on your phone. The map and stories are fetched for the area on screen
• Pause location at any time. Save a backup file, or erase everything

Also in Japanese, Spanish, Portuguese and Canadian French.

Map data from OpenStreetMap. Stories from Wikipedia, CC BY-SA 4.0. Maps and stories need a connection; your walk still counts without one.
""")

loc("en-CA", "Mosswalk: Fog Walking Map", "See streets you have walked",
 "explore,run,cycle,bike,hiking,trail,neighbourhood,city,travel,gps,pixel,discover,places,world,war",
 "Your city starts under soft pixel clouds. Walk, run or cycle to clear it, one block at a time. No ads, no accounts.",
 L["en-US"]["description"].replace("Also in Japanese, Spanish, Portuguese and Canadian French.", "In English and French, plus Japanese, Spanish and Portuguese.").replace("Dress your pixel explorer", "Pick colours and a hat for your pixel explorer"))

loc("fr-CA", "Mosswalk : carte à explorer", "Marche, dissipe le brouillard",
 "vélo,course,quartier,ville,voyage,gps,pixel,randonnée,découverte,monde,aventure,sentier,quête",
 "Le monde entier commence sous des nuages en pixels. Marche, cours ou pédale et vois tes rues apparaître. Sans pub ni compte.",
 """
Le monde entier est sous les nuages. Ils se dissipent là où tu marches, cours ou pédales.

Mosswalk est d’abord une carte : le vrai monde en pixel art coloré, qui se révèle au fil de tes sorties.

CE QUE TU PEUX FAIRE
• Dissiper les nuages rue par rue, partout dans le monde
• Continuer l’enregistrement avec l’iPhone verrouillé dans ta poche
• Écarter les trajets en auto ou en autobus grâce à la détection du mouvement
• Lire de courtes histoires tirées de Wikipédia sur les lieux autour de toi
• Déposer des épingles privées avec une note
• Trouver des feux de camp là où tu passes du temps
• Relever une quête chaque semaine
• Habiller ton explorateur et choisir un chien, un chat ou un raton laveur
• Partager une carte postale en laissant de côté ta maison et tes lieux privés

À TOI
• Sans publicité ni compte
• Tes marches restent sur ton téléphone. La carte et les histoires sont chargées pour la zone à l’écran
• Mets la localisation en pause quand tu veux. Sauvegarde un fichier ou efface tout

Données cartographiques d’OpenStreetMap. Histoires de Wikipédia, CC BY-SA 4.0. La carte et les histoires demandent une connexion.
""")

loc("ja", "Mosswalk: 歩いて霧が晴れる地図", "散歩で街が現れるドット絵マップ",
 "お出かけ,ウォーキング,旅行,記録,探索,冒険,ランニング,サイクリング,世界地図,足跡,街歩き,塗りつぶし,白地図,ピクセル,位置情報",
 "世界はふんわりしたドット絵の雲の下。歩く・走る・自転車で進むと、街が少しずつ現れます。広告もアカウント登録もありません。",
 """
世界中が雲におおわれています。歩いた場所、走った場所、自転車で通った場所の雲が晴れていきます。

Mosswalkはまず地図です。本物の世界を明るいドット絵で表示し、自分で行った場所が少しずつ現れます。

できること
• 世界のどこでも、通りごとに雲を晴らす
• iPhoneをロックしてポケットに入れたまま記録を続ける
• モーションの情報を使って、車やバスでの移動を除く
• まわりの場所についてのWikipediaの短いストーリーを読み、訪れたらスタンプ
• 自分だけのピンとメモを残す
• 長く過ごした場所にたき火が灯る
• 週に一度のクエスト
• ドット絵の探検家を着せ替え、犬・猫・アライグマから相棒を選ぶ
• 自宅やプライベートな場所を除いて、地図の絵はがきを共有

安心して使える
• 広告もアカウント登録もありません
• 歩いた記録はiPhoneに保存されます。地図とストーリーは画面に表示している範囲の分を読み込みます
• いつでも位置情報を一時停止できます。バックアップの保存や全消去もできます

地図データ: OpenStreetMap。ストーリー: Wikipedia（CC BY-SA 4.0）。地図とストーリーの表示には通信が必要です。
""")

loc("es-MX", "Mosswalk: mapa para caminar", "Explora y despeja la niebla",
 "correr,bici,senderismo,viaje,gps,pixel,aventura,ciudad,barrio,mundo,paseo,lugares,descubrir",
 "El mundo empieza bajo nubes de píxeles. Camina, corre o pedalea y mira cómo aparecen tus calles. Sin anuncios ni cuentas.",
 """
El mundo entero está bajo las nubes. Se despejan donde caminas, corres o andas en bici.

Mosswalk es ante todo un mapa: el mundo real en pixel art, que se va revelando con tus salidas.

LO QUE PUEDES HACER
• Despejar las nubes calle por calle, en cualquier parte del mundo
• Seguir grabando con el iPhone bloqueado en el bolsillo
• Dejar fuera los viajes en auto o autobús gracias a la detección de movimiento
• Leer historias breves de Wikipedia sobre los lugares cercanos
• Poner pines privados con una nota
• Encontrar fogatas donde pasas tu tiempo
• Cumplir una misión cada semana
• Vestir a tu explorador y elegir perro, gato o mapache
• Compartir una postal de tu mapa sin mostrar tu casa ni tus lugares privados

TUYO
• Sin anuncios ni cuentas
• Tus caminatas se quedan en tu teléfono. El mapa y las historias se descargan para la zona en pantalla
• Pausa la ubicación cuando quieras. Guarda una copia o borra todo

Datos del mapa de OpenStreetMap. Historias de Wikipedia, CC BY-SA 4.0. El mapa y las historias necesitan conexión.
""")

loc("pt-BR", "Mosswalk: mapa de caminhada", "Explore e descubra sua cidade",
 "névoa,corrida,bike,pedalar,trilha,viagem,gps,pixel,aventura,bairro,mundo,passeio,lugares,neblina",
 "O mundo começa coberto por nuvens em pixel art. Caminhe, corra ou pedale e veja suas ruas aparecerem. Sem anúncios e sem conta.",
 """
O mundo inteiro está sob as nuvens. Elas se abrem onde você caminha, corre ou pedala.

Mosswalk é antes de tudo um mapa: o mundo real em pixel art, revelado pelos seus trajetos.

O QUE VOCÊ PODE FAZER
• Abrir as nuvens rua por rua, em qualquer lugar do mundo
• Continuar gravando com o iPhone bloqueado no bolso
• Deixar de fora viagens de carro e ônibus com a detecção de movimento
• Ler histórias curtas da Wikipédia sobre lugares por perto
• Marcar pins particulares com uma nota
• Encontrar fogueiras onde você passa o tempo
• Cumprir uma missão por semana
• Vestir seu explorador e escolher cachorro, gato ou guaxinim
• Compartilhar um cartão-postal do mapa sem mostrar sua casa nem lugares particulares

SEU
• Sem anúncios e sem conta
• Suas caminhadas ficam no seu celular. O mapa e as histórias são baixados para a área na tela
• Pause a localização quando quiser. Salve um backup ou apague tudo

Dados do mapa do OpenStreetMap. Histórias da Wikipédia, CC BY-SA 4.0. O mapa e as histórias precisam de conexão.
""")

cpps = [
 {"name": "Stories", "locale": "en-US", "keywords": ["travel", "places"], "promo": "Walk up to a place and read its story. Short reads from Wikipedia, on a pixel map of the real world."},
 {"name": "Pixel explorer", "locale": "en-US", "keywords": ["pixel", "adventure"], "promo": "A pixel explorer, a pet and a real map that opens up as you walk."},
 {"name": "Run and ride", "locale": "en-US", "keywords": ["run", "bike", "tracker"], "promo": "Every run and ride clears new ground on your own map."},
]
json.dump({"locales": L, "cpps": cpps}, open("meta.json", "w"), ensure_ascii=False, indent=1)
