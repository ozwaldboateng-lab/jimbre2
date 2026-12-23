// 史実の親子（第31段）: 子の武将ID → 父の武将ID。両方がその年の名簿にいるときだけ結ぶ。
// 養子は、家を継いだ先の養父ではなく実の父を書くことがある（岩城親隆←伊達晴宗、蘆名盛隆←二階堂盛義など）。家が違えば跡継ぎには数えない
export const FATHER: Record<string, string> = {
  // 織田
  oda_nobunaga: 'oda_nobuhide', oda_nobuhiro: 'oda_nobuhide', oda_nobukane: 'oda_nobuhide', oda_nagamasu: 'oda_nobuhide', oda_nobukiyo: 'oda_nobuyasu_k',
  oda_nobutada: 'oda_nobunaga', oda_nobuo: 'oda_nobunaga', oda_nobutaka: 'oda_nobunaga', oda_hidenobu: 'oda_nobutada',
  // 今川・松平
  imagawa_ujizane: 'imagawa_yoshimoto', tokugawa_ieyasu: 'matsudaira_hirotada', tokugawa_hidetada: 'tokugawa_ieyasu',
  // 武田
  takeda_shingen: 'takeda_nobutora', takeda_nobushige: 'takeda_nobutora', takeda_nobukado: 'takeda_nobutora',
  takeda_yoshinobu: 'takeda_shingen', suwa_katsuyori: 'takeda_shingen', nishina_morinobu: 'takeda_shingen', takeda_nobutoyo: 'takeda_nobushige',
  // 長尾・上杉
  nagao_harukage: 'nagao_tamekage', uesugi_kenshin: 'nagao_tamekage', nagao_akikage: 'nagao_masakage', hojo_saburo: 'hojo_ujiyasu',
  // 北条
  hojo_ujiyasu: 'hojo_ujitsuna', hojo_ujitaka: 'hojo_ujitsuna',
  hojo_ujimasa: 'hojo_ujiyasu', hojo_ujiteru: 'hojo_ujiyasu', hojo_ujikuni: 'hojo_ujiyasu', hojo_ujinori: 'hojo_ujiyasu',
  hojo_ujinao: 'hojo_ujimasa', hojo_ujifusa: 'hojo_ujimasa', hojo_ujishige: 'hojo_tsunashige', hojo_ujikatsu: 'hojo_ujishige',
  // 関東
  satomi_yoshihiro: 'satomi_yoshitaka', satomi_yoshiyori: 'satomi_yoshitaka', satomi_yoshiyasu: 'satomi_yoshiyori',
  satake_yoshiaki: 'satake_yoshiatsu', satake_yoshishige: 'satake_yoshiaki', satake_yoshinobu: 'satake_yoshishige',
  oda_ujiharu: 'oda_masaharu', utsunomiya_hirotsuna: 'utsunomiya_hisatsuna', yura_kunishige: 'yura_narishige',
  ota_sukemasa: 'ota_sukeyori', ota_ujisuke: 'ota_sukemasa', ashikaga_yoshiuji: 'ashikaga_haruuji',
  // 奥羽
  date_harumune: 'date_tanemune', date_terumune: 'date_harumune', date_masamune: 'date_terumune', iwaki_chikataka: 'date_harumune',
  mogami_yoshiaki: 'mogami_yoshimori', ashina_moriuji: 'ashina_morikiyo', ashina_moritaka: 'nikaido_moriyoshi',
  nanbu_harumasa: 'nanbu_yasunobu', kasai_harunobu: 'kasai_harutane', osaki_yoshitaka: 'osaki_yoshinao',
  soma_moritane: 'soma_akitane', soma_yoshitane: 'soma_moritane', iwaki_sadataka: 'satake_yoshishige',
  nikaido_moriyoshi: 'nikaido_teruyuki', daihoji_yoshiuji: 'daihoji_yoshimasu', onodera_yoshimichi: 'onodera_kagemichi', akita_sanesue: 'ando_chikasue',
  // 北陸・畿内
  jinbo_nagazumi: 'jinbo_nagamoto', honganji_kennyo: 'honganji_shonyo', asakura_yoshikage: 'asakura_takakage',
  mitsuki_yoshiyori: 'miki_naoyori', mitsuki_yoritsuna: 'mitsuki_yoshiyori',
  azai_hisamasa: 'azai_sukemasa', azai_katamasa: 'azai_hisamasa', rokkaku_yoshikata: 'rokkaku_sadayori', rokkaku_yoshiharu: 'rokkaku_yoshikata',
  ashikaga_yoshiteru: 'ashikaga_yoshiharu', ashikaga_yoshiaki: 'ashikaga_yoshiharu',
  miyoshi_yoshioki: 'miyoshi_nagayoshi', miyoshi_yoshitsugu: 'sogo_kazumasa', sogo_masayasu: 'miyoshi_jikkyu',
  suzuki_shigehide: 'suzuki_shigeoki', kitabatake_tomonori: 'kitabatake_harutomo', kitabatake_tomofusa: 'kitabatake_tomonori',
  isshiki_yoshimichi: 'isshiki_yoshiyuki', isshiki_yoshisada: 'isshiki_yoshimichi', saito_tatsuoki: 'saito_yoshitatsu', kiso_yoshimasa: 'kiso_yoshiyasu',
  nagano_narimori: 'nagano_narimasa', matsunaga_hisamichi: 'matsunaga_hisahide', hosokawa_tadaoki: 'hosokawa_fujitaka', akechi_mitsuyoshi: 'akechi_mitsuhide',
  // 中国・四国
  akamatsu_yoshisuke: 'akamatsu_harumasa', akamatsu_norifusa: 'akamatsu_yoshisuke', bessho_nagaharu: 'bessho_yasuharu',
  mimura_motochika: 'mimura_iechika', mimura_sanechika: 'mimura_iechika',
  amago_kunihisa: 'amago_tsunehisa', amago_masahisa: 'amago_kunihisa', amago_katsuhisa: 'amago_masahisa', amago_yoshihisa: 'amago_haruhisa',
  mori_takamoto: 'mori_motonari', kikkawa_motoharu: 'mori_motonari', kobayakawa_takakage: 'mori_motonari', hoida_motokiyo: 'mori_motonari', suetsugu_motoyasu: 'mori_motonari',
  mori_terumoto: 'mori_takamoto', kikkawa_motonaga: 'kikkawa_motoharu', kikkawa_hiroie: 'kikkawa_motoharu', mori_hidemoto: 'hoida_motokiyo',
  murakami_motoyoshi: 'murakami_takeyoshi',
  chosokabe_motochika: 'chosokabe_kunichika', kira_chikasada: 'chosokabe_kunichika', kosokabe_chikayasu: 'chosokabe_kunichika',
  chosokabe_nobuchika: 'chosokabe_motochika', chosokabe_morichika: 'chosokabe_motochika',
  motoyama_shigetoki: 'motoyama_shigemune', motoyama_sadashige: 'motoyama_shigetoki',
  // 九州
  otomo_sorin: 'otomo_yoshiaki', otomo_yoshimune: 'otomo_sorin',
  arima_yoshisada: 'arima_harezumi', arima_yoshizumi: 'arima_yoshisada', arima_harunobu: 'arima_yoshisada',
  sagara_yoshihi: 'sagara_haruhiro', sagara_yorifusa: 'sagara_yoshihi', ito_yoshimasu: 'ito_yoshisuke', ito_suketake: 'ito_yoshisuke',
  shimazu_takahisa: 'shimazu_tadayoshi', shimazu_tadamasa: 'shimazu_tadayoshi', shimazu_naohisa: 'shimazu_tadayoshi',
  shimazu_yoshihisa: 'shimazu_takahisa', shimazu_yoshihiro: 'shimazu_takahisa', shimazu_toshihisa: 'shimazu_takahisa', shimazu_iehisa: 'shimazu_takahisa',
  shimazu_hisayasu: 'shimazu_yoshihiro', shimazu_tadatsune: 'shimazu_yoshihiro', shimazu_toyohisa: 'shimazu_iehisa', shimazu_tadatoki: 'shimazu_yoshitora',
  kimotsuki_yoshikane: 'kimotsuki_kanetsugu', kimotsuki_kanesuke: 'kimotsuki_kanetsugu', matsura_shigenobu: 'matsura_takanobu',
  ryuzoji_masaie: 'ryuzoji_takanobu', nabeshima_katsushige: 'nabeshima_naoshige',
  // 1582・1600年の家
  sanada_masayuki: 'sanada_yukitaka', sanada_nobutada: 'sanada_yukitaka', sanada_nobuyuki: 'sanada_masayuki', sanada_nobushige: 'sanada_masayuki', sanada_yukimasa: 'sanada_nobushige',
  kuroda_nagamasa: 'kuroda_yoshitaka', ikoma_kazumasa: 'ikoma_chikamasa', otani_yoshiharu: 'otani_yoshitsugu', asano_yoshinaga: 'asano_nagamasa',
  horio_tadauji: 'horio_yoshiharu', maeda_toshinaga: 'maeda_toshiie', maeda_toshimasa: 'maeda_toshiie', maeda_toshitsune: 'maeda_toshiie',
  toyotomi_hideyori: 'kinoshita_tokichiro', koide_yoshimasa: 'koide_hidemasa', kobayakawa_hideaki: 'kinoshita_iesada',
};
