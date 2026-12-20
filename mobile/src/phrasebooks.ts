// More offline phrasebooks: the same 28 traveller phrases in many languages.
// Each line is one phrase, in the order of KEYS. "text~say" adds how to say it; "-" means not in this book.
import type { Phrase, PhraseCat } from './phrases';

const KEYS: [PhraseCat, string][] = [
  ['basics', 'Hello'], ['basics', 'Thank you'], ['basics', 'Please'], ['basics', 'Yes / No'], ['basics', 'Excuse me / Sorry'],
  ['basics', "I don't understand"], ['basics', 'Do you speak English?'], ['basics', 'Goodbye'],
  ['taxi', 'Take me to this address'], ['taxi', 'Stop here'], ['taxi', 'How much to go there?'],
  ['directions', 'Where is the toilet?'], ['directions', 'Where is the hotel?'], ['directions', 'Left / Right'], ['directions', 'Straight ahead'],
  ['food', 'Is this halal?'], ['food', 'No pork, please'], ['food', "I'm vegetarian"], ['food', 'Water, please'], ['food', 'The bill, please'], ['food', 'Delicious!'],
  ['shopping', 'How much is it?'], ['shopping', 'Too expensive'], ['shopping', 'Can I pay by card?'],
  ['emergency', 'Help!'], ['emergency', 'Call the police'], ['emergency', 'I need a doctor'], ['emergency', 'Where is the hospital?'],
];

const RAW: Record<string, string> = {
  fr: `Bonjour
Merci
S'il vous plaît
Oui / Non
Excusez-moi / Pardon
Je ne comprends pas
Vous parlez anglais ?
Au revoir
Emmenez-moi à cette adresse, s'il vous plaît
Arrêtez-vous ici
C'est combien pour aller là-bas ?
Où sont les toilettes ?
Où est l'hôtel ?
À gauche / À droite
Tout droit
C'est halal ?
Sans porc, s'il vous plaît
Je suis végétarien (végétarienne)
De l'eau, s'il vous plaît
L'addition, s'il vous plaît
C'est délicieux !
C'est combien ?
C'est trop cher
Je peux payer par carte ?
Au secours !
Appelez la police
J'ai besoin d'un médecin
Où est l'hôpital ?`,
  es: `Hola
Gracias
Por favor
Sí / No
Perdón / Disculpe
No entiendo
¿Habla inglés?
Adiós
Lléveme a esta dirección, por favor
Pare aquí, por favor
¿Cuánto cuesta ir allá?
¿Dónde está el baño?
¿Dónde está el hotel?
Izquierda / Derecha
Todo recto
¿Esto es halal?
Sin cerdo, por favor
Soy vegetariano (vegetariana)
Agua, por favor
La cuenta, por favor
¡Delicioso!
¿Cuánto cuesta?
Es muy caro
¿Puedo pagar con tarjeta?
¡Ayuda!
Llame a la policía
Necesito un médico
¿Dónde está el hospital?`,
  it: `Buongiorno / Ciao
Grazie
Per favore
Sì / No
Mi scusi
Non capisco
Parla inglese?
Arrivederci
Mi porti a questo indirizzo, per favore
Si fermi qui
Quanto costa andare lì?
Dov'è il bagno?
Dov'è l'albergo?
Sinistra / Destra
Sempre dritto
È halal?
Senza maiale, per favore
Sono vegetariano (vegetariana)
Acqua, per favore
Il conto, per favore
Buonissimo!
Quanto costa?
È troppo caro
Posso pagare con la carta?
Aiuto!
Chiami la polizia
Ho bisogno di un medico
Dov'è l'ospedale?`,
  de: `Hallo / Guten Tag
Danke
Bitte
Ja / Nein
Entschuldigung
Ich verstehe nicht
Sprechen Sie Englisch?
Auf Wiedersehen
Bringen Sie mich bitte zu dieser Adresse
Halten Sie bitte hier
Was kostet es bis dorthin?
Wo ist die Toilette?
Wo ist das Hotel?
Links / Rechts
Geradeaus
Ist das halal?
Ohne Schweinefleisch, bitte
Ich bin Vegetarier (Vegetarierin)
Wasser, bitte
Die Rechnung, bitte
Sehr lecker!
Was kostet das?
Zu teuer
Kann ich mit Karte zahlen?
Hilfe!
Rufen Sie die Polizei
Ich brauche einen Arzt
Wo ist das Krankenhaus?`,
  el: `Γεια σας~Yia sas
Ευχαριστώ~Efcharistó
Παρακαλώ~Parakaló
Ναι / Όχι~Ne / Óchi
Συγγνώμη~Signómi
Δεν καταλαβαίνω~Den katalavéno
Μιλάτε αγγλικά;~Miláte angliká?
Αντίο~Adío
Πηγαίνετέ με σε αυτή τη διεύθυνση~Pigénete me se aftí ti diéfthinsi
Σταματήστε εδώ~Stamatíste edó
Πόσο κοστίζει μέχρι εκεί;~Póso kostízi méchri ekí?
Πού είναι η τουαλέτα;~Pou íne i toualéta?
Πού είναι το ξενοδοχείο;~Pou íne to xenodochío?
Αριστερά / Δεξιά~Aristerá / Dexiá
Ευθεία~Efthía
Είναι χαλάλ;~Íne halál?
Χωρίς χοιρινό, παρακαλώ~Chorís chirinó, parakaló
Είμαι χορτοφάγος~Íme chortofágos
Νερό, παρακαλώ~Neró, parakaló
Τον λογαριασμό, παρακαλώ~Ton logariasmó, parakaló
Πολύ νόστιμο!~Polí nóstimo!
Πόσο κάνει;~Póso káni?
Πολύ ακριβό~Polí akrivó
Μπορώ να πληρώσω με κάρτα;~Boró na pliróso me kárta?
Βοήθεια!~Voíthia!
Καλέστε την αστυνομία~Kaléste tin astinomía
Χρειάζομαι γιατρό~Chriázome yiatró
Πού είναι το νοσοκομείο;~Pou íne to nosokomío?`,
  tr: `Merhaba
Teşekkür ederim
Lütfen
Evet / Hayır
Affedersiniz / Pardon
Anlamıyorum
İngilizce biliyor musunuz?
Hoşça kalın
Beni bu adrese götürün, lütfen
Burada durun
Oraya ne kadar?
Tuvalet nerede?
Otel nerede?
Sol / Sağ
Dümdüz
Bu helal mi?
Domuz eti olmasın, lütfen
Vejetaryenim
Su, lütfen
Hesap, lütfen
Çok lezzetli!
Ne kadar?
Çok pahalı
Kartla ödeyebilir miyim?
İmdat!
Polis çağırın
Doktora ihtiyacım var
Hastane nerede?`,
  ar: `مرحبا~marhaban
شكراً~shukran
من فضلك~min fadlak
نعم / لا~na'am / la
عفواً / آسف~'afwan / aasif
لا أفهم~la afham
هل تتكلم الإنجليزية؟~hal tatakallam al-ingliziya?
مع السلامة~ma'a as-salama
خذني إلى هذا العنوان~khudhni ila hadha al-'unwan
توقف هنا~tawaqqaf huna
كم الأجرة إلى هناك؟~kam al-ujra ila hunak?
أين الحمام؟~ayna al-hammam?
أين الفندق؟~ayna al-funduq?
يسار / يمين~yasar / yamin
على طول~'ala tool
هل هذا حلال؟~hal hadha halal?
بدون لحم خنزير من فضلك~bidoon lahm khinzir, min fadlak
أنا نباتي~ana nabati
ماء من فضلك~maa', min fadlak
الحساب من فضلك~al-hisab, min fadlak
لذيذ جداً!~ladhidh jiddan!
بكم هذا؟~bikam hadha?
غالي جداً~ghali jiddan
هل أستطيع الدفع بالبطاقة؟~hal astati' ad-daf' bil-bitaqa?
النجدة!~an-najda!
اتصل بالشرطة~ittasil bish-shurta
أحتاج إلى طبيب~ahtaj ila tabib
أين المستشفى؟~ayna al-mustashfa?`,
  th: `สวัสดี ครับ/ค่ะ~sawatdee khrap/kha
ขอบคุณ ครับ/ค่ะ~khop khun khrap/kha
กรุณา~karuna
ใช่ / ไม่ใช่~chai / mai chai
ขอโทษ~kho thot
ไม่เข้าใจ~mai khao jai
พูดภาษาอังกฤษได้ไหม~phut phasa angkrit dai mai?
ลาก่อน~la kon
ไปที่อยู่นี้~pai thi yu ni
จอดตรงนี้~jot trong ni
ไปที่นั่นเท่าไหร่~pai thi nan thao rai?
ห้องน้ำอยู่ที่ไหน~hong nam yu thi nai?
โรงแรมอยู่ที่ไหน~rong raem yu thi nai?
ซ้าย / ขวา~sai / khwa
ตรงไป~trong pai
อันนี้ฮาลาลไหม~an ni halal mai?
ไม่ใส่หมู~mai sai mu
ฉันกินมังสวิรัติ~chan kin mangsawirat
ขอน้ำเปล่า~kho nam plao
เช็คบิล~chek bin
อร่อยมาก~aroi mak!
เท่าไหร่~thao rai?
แพงไป~phaeng pai
จ่ายด้วยบัตรได้ไหม~jai duay bat dai mai?
ช่วยด้วย~chuay duay!
เรียกตำรวจ~riak tamruat
ต้องการหมอ~tong kan mo
โรงพยาบาลอยู่ที่ไหน~rong phayaban yu thi nai?`,
  vi: `Xin chào
Cảm ơn
Làm ơn
Vâng / Không
Xin lỗi
Tôi không hiểu
Bạn có nói tiếng Anh không?
Tạm biệt
Đưa tôi đến địa chỉ này
Dừng ở đây
Đi đến đó bao nhiêu tiền?
Nhà vệ sinh ở đâu?
Khách sạn ở đâu?
Trái / Phải
Đi thẳng
Món này có halal không?
Không có thịt heo
Tôi ăn chay
Cho tôi nước
Tính tiền
Ngon quá!
Bao nhiêu tiền?
Đắt quá
Tôi trả bằng thẻ được không?
Cứu tôi với!
Gọi cảnh sát
Tôi cần bác sĩ
Bệnh viện ở đâu?`,
  id: `Halo / Selamat pagi
Terima kasih
Tolong / Silakan
Ya / Tidak
Permisi / Maaf
Saya tidak mengerti
Bisa bahasa Inggris?
Sampai jumpa
Tolong antar saya ke alamat ini
Berhenti di sini
Berapa ongkos ke sana?
Toiletnya di mana?
Hotelnya di mana?
Kiri / Kanan
Lurus
Apakah ini halal?
Tanpa babi
Saya vegetarian
Air putih, tolong
Minta bonnya
Enak sekali!
Berapa harganya?
Terlalu mahal
Bisa bayar pakai kartu?
Tolong!
Panggil polisi
Saya perlu dokter
Rumah sakit di mana?`,
  zh: `你好~nǐ hǎo
谢谢~xièxie
请~qǐng
是 / 不是~shì / bú shì
对不起~duìbuqǐ
我听不懂~wǒ tīng bu dǒng
你会说英语吗？~nǐ huì shuō yīngyǔ ma?
再见~zàijiàn
请带我去这个地址~qǐng dài wǒ qù zhège dìzhǐ
在这里停~zài zhèlǐ tíng
去那里多少钱？~qù nàlǐ duōshao qián?
洗手间在哪里？~xǐshǒujiān zài nǎlǐ?
酒店在哪里？~jiǔdiàn zài nǎlǐ?
左 / 右~zuǒ / yòu
一直走~yìzhí zǒu
这是清真的吗？~zhè shì qīngzhēn de ma?
不要猪肉~bú yào zhūròu
我吃素~wǒ chī sù
请给我水~qǐng gěi wǒ shuǐ
买单~mǎidān
很好吃！~hěn hǎochī!
多少钱？~duōshao qián?
太贵了~tài guì le
可以刷卡吗？~kěyǐ shuākǎ ma?
救命！~jiùmìng!
请叫警察~qǐng jiào jǐngchá
我需要医生~wǒ xūyào yīshēng
医院在哪里？~yīyuàn zài nǎlǐ?`,
  hi: `नमस्ते~namaste
धन्यवाद~dhanyavaad
कृपया~kripya
हाँ / नहीं~haan / nahin
माफ़ कीजिए~maaf kijiye
मैं नहीं समझा~main nahin samjha
क्या आप अंग्रेज़ी बोलते हैं?~kya aap angrezi bolte hain?
अलविदा~alvida
मुझे इस पते पर ले चलिए~mujhe is pate par le chaliye
यहाँ रुकिए~yahaan rukiye
वहाँ जाने का कितना लगेगा?~vahaan jaane ka kitna lagega?
शौचालय कहाँ है?~shauchalay kahaan hai?
होटल कहाँ है?~hotel kahaan hai?
बाएँ / दाएँ~baayen / daayen
सीधे~seedhe
क्या यह हलाल है?~kya yah halal hai?
सूअर का मांस नहीं~suar ka maans nahin
मैं शाकाहारी हूँ~main shaakaahaari hoon
पानी दीजिए~paani dijiye
बिल दीजिए~bill dijiye
बहुत स्वादिष्ट!~bahut svaadisht!
कितने का है?~kitne ka hai?
बहुत महँगा है~bahut mahanga hai
क्या कार्ड से भुगतान कर सकते हैं?~kya card se bhugtaan kar sakte hain?
बचाओ!~bachao!
पुलिस को बुलाइए~police ko bulaiye
मुझे डॉक्टर चाहिए~mujhe doctor chahiye
अस्पताल कहाँ है?~aspataal kahaan hai?`,
  ko: `안녕하세요~annyeonghaseyo
감사합니다~gamsahamnida
주세요~juseyo
네 / 아니요~ne / aniyo
실례합니다 / 죄송합니다~sillyehamnida / joesonghamnida
이해가 안 돼요~ihaega an dwaeyo
영어 하세요?~yeongeo haseyo?
안녕히 계세요~annyeonghi gyeseyo
이 주소로 가 주세요~i jusoro ga juseyo
여기서 세워 주세요~yeogiseo sewo juseyo
거기까지 얼마예요?~geogikkaji eolmayeyo?
화장실이 어디예요?~hwajangsiri eodiyeyo?
호텔이 어디예요?~hoteri eodiyeyo?
왼쪽 / 오른쪽~oenjjok / oreunjjok
직진~jikjin
할랄이에요?~hallarieyo?
돼지고기 빼 주세요~dwaejigogi ppae juseyo
저는 채식주의자예요~jeoneun chaesikjuuijayeyo
물 주세요~mul juseyo
계산서 주세요~gyesanseo juseyo
정말 맛있어요!~jeongmal masisseoyo!
얼마예요?~eolmayeyo?
너무 비싸요~neomu bissayo
카드 돼요?~kadeu dwaeyo?
도와주세요!~dowajuseyo!
경찰을 불러 주세요~gyeongchareul bulleo juseyo
의사가 필요해요~uisaga piryohaeyo
병원이 어디예요?~byeongwoni eodiyeyo?`,
  ru: `Здравствуйте~zdravstvuyte
Спасибо~spasibo
Пожалуйста~pozhaluysta
Да / Нет~da / net
Извините~izvinite
Я не понимаю~ya ne ponimayu
Вы говорите по-английски?~vy govorite po-angliyski?
До свидания~do svidaniya
Отвезите меня по этому адресу~otvezite menya po etomu adresu
Остановите здесь~ostanovite zdes'
Сколько стоит туда доехать?~skol'ko stoit tuda doyekhat'?
Где туалет?~gde tualet?
Где гостиница?~gde gostinitsa?
Налево / Направо~nalevo / napravo
Прямо~pryamo
Это халяль?~eto khalyal'?
Без свинины, пожалуйста~bez svininy, pozhaluysta
Я вегетарианец (вегетарианка)~ya vegetarianets (vegetarianka)
Воды, пожалуйста~vody, pozhaluysta
Счёт, пожалуйста~schyot, pozhaluysta
Очень вкусно!~ochen' vkusno!
Сколько стоит?~skol'ko stoit?
Слишком дорого~slishkom dorogo
Можно оплатить картой?~mozhno oplatit' kartoy?
Помогите!~pomogite!
Вызовите полицию~vyzovite politsiyu
Мне нужен врач~mne nuzhen vrach
Где больница?~gde bol'nitsa?`,
  ka: `გამარჯობა~gamarjoba
მადლობა~madloba
გთხოვთ~gtkhovt
კი / არა~ki / ara
ბოდიში~bodishi
არ მესმის~ar mesmis
ინგლისური იცით?~inglisuri itsit?
ნახვამდის~nakhvamdis
ამ მისამართზე წამიყვანეთ~am misamartze tsamiqvanet
აქ გააჩერეთ~ak gaacheret
რა ღირს იქამდე?~ra ghirs ikamde?
სად არის ტუალეტი?~sad aris tualeti?
სად არის სასტუმრო?~sad aris sastumro?
მარცხნივ / მარჯვნივ~martskhniv / marjvniv
პირდაპირ~pirdapir
ეს ჰალალია?~es halalia?
ღორის ხორცის გარეშე, თუ შეიძლება~ghoris khortsis gareshe, tu sheidzleba
ვეგეტარიანელი ვარ~vegetarianeli var
წყალი, თუ შეიძლება~tsqali, tu sheidzleba
ანგარიში, თუ შეიძლება~angarishi, tu sheidzleba
გემრიელია!~gemrielia!
რა ღირს?~ra ghirs?
ძალიან ძვირია~dzalian dzviria
ბარათით გადახდა შეიძლება?~baratit gadakhda sheidzleba?
მიშველეთ!~mishvelet!
გამოიძახეთ პოლიცია~gamoidzakhet politsia
ექიმი მჭირდება~ekimi mchirdeba
სად არის საავადმყოფო?~sad aris saavadmqopo?`,
  sq: `Përshëndetje
Faleminderit
Ju lutem
Po / Jo
Më falni
Nuk kuptoj
Flisni anglisht?
Mirupafshim
Më çoni në këtë adresë, ju lutem
Ndaloni këtu
Sa kushton deri atje?
Ku është tualeti?
Ku është hoteli?
Majtas / Djathtas
Drejt
A është hallall?
Pa mish derri, ju lutem
Jam vegjetarian (vegjetariane)
Ujë, ju lutem
Llogarinë, ju lutem
Shumë e shijshme!
Sa kushton?
Shumë shtrenjtë
A mund të paguaj me kartë?
Ndihmë!
Thirrni policinë
Më duhet një mjek
Ku është spitali?`,
  is: `Halló / Góðan dag
Takk
Vinsamlegast
Já / Nei
Afsakið
Ég skil ekki
Talar þú ensku?
Bless
Farðu með mig á þetta heimilisfang
Stoppaðu hér
Hvað kostar að fara þangað?
Hvar er klósettið?
Hvar er hótelið?
Vinstri / Hægri
Beint áfram
Er þetta halal?
Ekkert svínakjöt, takk
Ég er grænmetisæta
Vatn, takk
Reikninginn, takk
Mjög gott!
Hvað kostar þetta?
Of dýrt
Get ég borgað með korti?
Hjálp!
Hringdu í lögregluna
Ég þarf lækni
Hvar er sjúkrahúsið?`,
  // Rwanda: English and French are widely spoken too; this book keeps to the phrases we are sure of.
  rw: `Muraho
Murakoze
-
Yego / Oya
Mbabarira
Sinumva
Uvuga icyongereza?
Murabeho
-
Hagarara hano
-
Ubwiherero buri he?
-
Ibumoso / Iburyo
-
-
-
-
Amazi
-
Biraryoshye!
Ni angahe?
Birahenze cyane
-
Mutabare!
-
Nkeneye muganga
Ibitaro biri he?`,
};

export type Book = Partial<Record<PhraseCat, Phrase[]>>;

function build(raw: string): Book {
  const lines = raw.split('\n');
  const book: Book = {};
  KEYS.forEach(([cat, en], i) => {
    const line = (lines[i] ?? '-').trim();
    if (!line || line === '-') return;
    const [text, say] = line.split('~');
    (book[cat] ??= []).push(say ? { en, text: text.trim(), say: say.trim() } : { en, text: text.trim() });
  });
  return book;
}

export const MORE_BOOKS: Record<string, Book> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k, build(v)]));
