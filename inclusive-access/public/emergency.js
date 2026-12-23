/* Emergency Centre. Runs after app.js and life.js (uses the window.IA bridge).
   Contacts, messages and personal information stay in this browser; nothing here is sent to the server.
   The site never calls or sends anything itself: links open the person's own phone, SMS or WhatsApp app. */
(() => {
  'use strict';
  const IA = window.IA;
  const root = document.getElementById('emRoot');
  if (!IA || !root) return;
  const { $, esc, toast, store } = IA;
  const LANGS = ['en', 'ta', 'hi'];
  const LANG_NAMES = { en: 'English', ta: 'தமிழ்', hi: 'हिन्दी' };
  const VERIFIED = '23 December 2026';

  /* key: [English, Tamil, Hindi] */
  const L = {
    warn_h: ['This website cannot call for help by itself.', 'இந்த இணையதளம் தானாக உதவியை அழைக்க முடியாது.', 'यह वेबसाइट अपने आप मदद नहीं बुला सकती।'],
    warn: ['You must press Call or Send in your own phone. In danger, call 112.', 'உங்கள் தொலைபேசியில் நீங்களே அழைக்கவோ அனுப்பவோ வேண்டும். ஆபத்தில் 112-ஐ அழைக்கவும்.', 'आपको अपने फ़ोन में खुद कॉल या भेजें दबाना होगा। ख़तरे में 112 पर कॉल करें।'],
    sos: ['SOS', 'SOS', 'SOS'], sos_sub: ['Open emergency actions', 'அவசர செயல்களைத் திற', 'आपातकालीन विकल्प खोलें'],
    call112: ['Call 112', '112-ஐ அழை', '112 पर कॉल करें'], send_em: ['Send emergency message', 'அவசரச் செய்தி அனுப்பு', 'आपात संदेश भेजें'],
    share_loc: ['Share my location', 'என் இருப்பிடத்தைப் பகிர்', 'मेरा स्थान साझा करें'], trusted: ['Trusted contacts', 'நம்பிக்கையான தொடர்புகள்', 'भरोसेमंद संपर्क'],
    instructions: ['What to do', 'என்ன செய்ய வேண்டும்', 'क्या करें'], primary_is: ['Primary contact', 'முதன்மைத் தொடர்பு', 'मुख्य संपर्क'],
    no_primary: ['No trusted contact saved yet.', 'இன்னும் தொடர்பு சேமிக்கப்படவில்லை.', 'अभी कोई संपर्क सहेजा नहीं गया।'],
    call_name: ['Call', 'அழை', 'कॉल करें'], confirm_note: ['Each button opens your phone. You confirm the call or press send there.', 'ஒவ்வொரு பொத்தானும் உங்கள் தொலைபேசியைத் திறக்கும். அங்கு நீங்கள் உறுதிசெய்ய வேண்டும்.', 'हर बटन आपका फ़ोन खोलता है। वहाँ आपको पुष्टि करनी होगी।'],
    emergency_h: ['Emergency numbers (India)', 'அவசர எண்கள் (இந்தியா)', 'आपातकालीन नंबर (भारत)'], support_h: ['Disability information and support (not emergency services)', 'மாற்றுத்திறனாளர் தகவல் மற்றும் ஆதரவு (அவசர சேவை அல்ல)', 'दिव्यांग जानकारी और सहायता (आपात सेवा नहीं)'],
    support_note: ['These lines may not answer at night or on holidays.', 'இரவிலோ விடுமுறை நாட்களிலோ பதில் கிடைக்காமல் இருக்கலாம்.', 'रात या छुट्टी के दिन जवाब न मिल सकता है।'],
    n112: ['All emergencies: police, fire, ambulance', 'அனைத்து அவசரங்கள்: காவல், தீ, ஆம்புலன்ஸ்', 'सभी आपात स्थितियाँ: पुलिस, आग, एम्बुलेंस'],
    n108: ['Emergency ambulance (Tamil Nadu and many states)', 'அவசர ஆம்புலன்ஸ் (தமிழ்நாடு மற்றும் பல மாநிலங்கள்)', 'आपात एम्बुलेंस (तमिलनाडु व कई राज्य)'],
    n102: ['Patient transport, mainly for mothers and babies in many states', 'நோயாளி போக்குவரத்து, பல மாநிலங்களில் முக்கியமாகத் தாய் சேய்க்கு', 'रोगी परिवहन, कई राज्यों में मुख्यतः माँ और शिशु के लिए'],
    n1098: ['Child Helpline', 'குழந்தைகள் உதவி எண்', 'चाइल्ड हेल्पलाइन'], n181: ['Women Helpline', 'பெண்கள் உதவி எண்', 'महिला हेल्पलाइन'],
    n14456: ['National disability information helpline', 'தேசிய மாற்றுத்திறனாளர் தகவல் உதவி எண்', 'राष्ट्रीय दिव्यांग सूचना हेल्पलाइन'],
    nMob: ['Disability Helpline (mobile number listed by DEPwD)', 'மாற்றுத்திறனாளர் உதவி எண் (DEPwD பட்டியலிட்ட கைபேசி எண்)', 'दिव्यांग हेल्पलाइन (DEPwD में सूचीबद्ध मोबाइल नंबर)'],
    nTN: ['Tamil Nadu differently abled helpline', 'தமிழ்நாடு மாற்றுத்திறனாளிகள் உதவி எண்', 'तमिलनाडु दिव्यांग हेल्पलाइन'],
    nVideo: ['Tamil Nadu video calling for people with hearing impairment', 'செவித்திறன் குறையுடையோருக்கான வீடியோ அழைப்பு (தமிழ்நாடு)', 'श्रवण बाधित लोगों के लिए वीडियो कॉल (तमिलनाडु)'],
    source: ['Official source', 'அதிகாரப்பூர்வ ஆதாரம்', 'आधिकारिक स्रोत'], checked: ['Numbers checked on {d}. They can change: review them regularly.', '{d} அன்று எண்கள் சரிபார்க்கப்பட்டன. அவை மாறலாம்.', 'नंबर {d} को जाँचे गए। ये बदल सकते हैं।'],
    msgs_h: ['Emergency messages', 'அவசரச் செய்திகள்', 'आपात संदेश'], msg_lang: ['Message language', 'செய்தி மொழி', 'संदेश की भाषा'], chosen: ['Chosen message', 'தேர்ந்தெடுத்த செய்தி', 'चुना गया संदेश'],
    speak: ['Speak aloud', 'உரக்கப் படி', 'बोलकर सुनाएँ'], full: ['Full screen', 'முழுத்திரை', 'पूरी स्क्रीन'], flash: ['Flash', 'ஒளிரச் செய்', 'फ्लैश'], copy: ['Copy', 'நகலெடு', 'कॉपी'],
    sms: ['SMS', 'SMS', 'SMS'], wa: ['WhatsApp', 'WhatsApp', 'WhatsApp'], other: ['Share another way', 'வேறு வழியில் பகிர்', 'अन्य तरीके से साझा करें'],
    send_to: ['Send to', 'யாருக்கு அனுப்ப', 'किसे भेजें'], choose_in_app: ['Choose in my app', 'செயலியில் தேர்வு செய்வேன்', 'ऐप में चुनूँगा'],
    not_sent: ['Nothing is sent until you press send in your app.', 'செயலியில் அனுப்பு அழுத்தும் வரை எதுவும் அனுப்பப்படாது.', 'ऐप में भेजें दबाने तक कुछ नहीं भेजा जाता।'],
    copied: ['Copied.', 'நகலெடுக்கப்பட்டது.', 'कॉपी हो गया।'], copy_fail: ['Could not copy.', 'நகலெடுக்க முடியவில்லை.', 'कॉपी नहीं हो सका।'],
    loc_h: ['My location', 'என் இருப்பிடம்', 'मेरा स्थान'], loc_get: ['Get my location', 'என் இருப்பிடத்தைப் பெறு', 'मेरा स्थान पता करें'], loc_wait: ['Waiting for your permission and location…', 'அனுமதிக்காகவும் இருப்பிடத்திற்காகவும் காத்திருக்கிறது…', 'अनुमति और स्थान की प्रतीक्षा…'],
    loc_ok: ['Location added to your message. It has not been sent.', 'இருப்பிடம் செய்தியில் சேர்க்கப்பட்டது. இன்னும் அனுப்பப்படவில்லை.', 'स्थान संदेश में जोड़ा गया। अभी भेजा नहीं गया।'],
    loc_denied: ['Location permission was denied. Type where you are below, or allow location in your browser settings.', 'இருப்பிட அனுமதி மறுக்கப்பட்டது. நீங்கள் இருக்கும் இடத்தைக் கீழே எழுதுங்கள்.', 'स्थान की अनुमति नहीं मिली। नीचे लिखें कि आप कहाँ हैं।'],
    loc_fail: ['Could not find your location. Type where you are below.', 'இருப்பிடத்தைக் கண்டறிய முடியவில்லை. கீழே எழுதுங்கள்.', 'स्थान नहीं मिला। नीचे लिखें।'],
    loc_manual: ['Or type where you are', 'அல்லது நீங்கள் இருக்கும் இடத்தை எழுதுங்கள்', 'या लिखें कि आप कहाँ हैं'], loc_remove: ['Remove location', 'இருப்பிடத்தை நீக்கு', 'स्थान हटाएँ'], loc_label: ['My location', 'என் இருப்பிடம்', 'मेरा स्थान'],
    modes_h: ['Communication help', 'தொடர்பு உதவி', 'संचार सहायता'],
    m_hear: ['Hearing', 'கேட்டல்', 'सुनना'], m_hear_d: ['Show a large message or flash the screen.', 'பெரிய செய்தியைக் காட்டுங்கள் அல்லது திரையை ஒளிரச் செய்யுங்கள்.', 'बड़ा संदेश दिखाएँ या स्क्रीन चमकाएँ।'],
    sign: ['Sign language resources (ISLRTC)', 'சைகை மொழி வளங்கள் (ISLRTC)', 'सांकेतिक भाषा संसाधन (ISLRTC)'], relay: ['ISL video relay on WhatsApp: 8929667579', 'WhatsApp வீடியோ ரிலே: 8929667579', 'WhatsApp वीडियो रिले: 8929667579'],
    m_speech: ['Speech', 'பேச்சு', 'बोलना'], m_speech_d: ['Choose a card and let the phone speak it, or write your own.', 'அட்டையைத் தேர்ந்து தொலைபேசி பேசட்டும், அல்லது நீங்களே எழுதுங்கள்.', 'कार्ड चुनें और फ़ोन से बुलवाएँ, या अपना लिखें।'], own: ['Write my own message', 'என் செய்தியை எழுது', 'अपना संदेश लिखें'],
    m_see: ['Vision', 'பார்வை', 'देखना'], m_see_d: ['Works with screen readers. Use voice commands or listen to instructions.', 'திரை வாசிப்பான்களுடன் செயல்படும். குரல் கட்டளைகளைப் பயன்படுத்துங்கள்.', 'स्क्रीन रीडर के साथ चलता है। आवाज़ से आदेश दें।'],
    m_move: ['Mobility', 'இயக்கம்', 'चलना-फिरना'], m_move_d: ['Big buttons, one tap to your contact, and voice control.', 'பெரிய பொத்தான்கள், ஒரே தொடுதலில் தொடர்பு, குரல் கட்டுப்பாடு.', 'बड़े बटन, एक टैप में संपर्क और आवाज़ नियंत्रण।'],
    voice: ['Start voice commands', 'குரல் கட்டளைகளைத் தொடங்கு', 'आवाज़ आदेश शुरू करें'], voice_hint: ['Say in English: "SOS", "call 112", "speak message", "full screen", "share location" or "read instructions".', 'ஆங்கிலத்தில் சொல்லுங்கள்: "SOS", "call 112", "speak message", "full screen", "share location", "read instructions".', 'अंग्रेज़ी में बोलें: "SOS", "call 112", "speak message", "full screen", "share location", "read instructions".'],
    read_aloud: ['Read aloud', 'உரக்கப் படி', 'पढ़कर सुनाएँ'], name: ['Name', 'பெயர்', 'नाम'], phone: ['Phone number', 'தொலைபேசி எண்', 'फ़ोन नंबर'], add: ['Add', 'சேர்', 'जोड़ें'], save: ['Save', 'சேமி', 'सहेजें'], cancel: ['Cancel', 'ரத்து', 'रद्द करें'],
    edit: ['Edit', 'திருத்து', 'बदलें'], del: ['Delete', 'நீக்கு', 'हटाएँ'], make_primary: ['Make primary', 'முதன்மையாக்கு', 'मुख्य बनाएँ'], del_q: ['Delete {n}?', '{n} நீக்கவா?', '{n} हटाएँ?'],
    bad_phone: ['Enter a name and a valid phone number.', 'பெயரும் சரியான எண்ணும் உள்ளிடுங்கள்.', 'नाम और सही फ़ोन नंबर लिखें।'], max: ['The limit has been reached.', 'வரம்பை எட்டியது.', 'सीमा पूरी हो गई।'], saved: ['Saved.', 'சேமிக்கப்பட்டது.', 'सहेजा गया।'], none: ['Nothing saved yet.', 'இன்னும் எதுவும் சேமிக்கப்படவில்லை.', 'अभी कुछ सहेजा नहीं।'],
    device: ['Saved only in this browser. Anyone who uses this device can see it.', 'இந்த உலாவியில் மட்டும் சேமிக்கப்படும். இந்தச் சாதனத்தைப் பயன்படுத்துவோர் பார்க்க முடியும்.', 'केवल इस ब्राउज़र में सहेजा जाता है। इस डिवाइस का उपयोग करने वाला देख सकता है।'],
    my_h: ['My own messages', 'என் சொந்தச் செய்திகள்', 'मेरे अपने संदेश'], title: ['Title', 'தலைப்பு', 'शीर्षक'], in_en: ['Message in English', 'ஆங்கிலச் செய்தி', 'अंग्रेज़ी संदेश'], in_ta: ['Message in Tamil', 'தமிழ்ச் செய்தி', 'तमिल संदेश'], in_hi: ['Message in Hindi', 'இந்திச் செய்தி', 'हिंदी संदेश'],
    pin: ['Frequently used', 'அடிக்கடி பயன்படுத்துவது', 'अक्सर इस्तेमाल'],
    info_h: ['Personal emergency information (optional)', 'தனிப்பட்ட அவசரத் தகவல் (விருப்பம்)', 'निजी आपात जानकारी (वैकल्पिक)'], notes: ['Medical notes', 'மருத்துவக் குறிப்புகள்', 'चिकित्सा नोट'], allergies: ['Allergies', 'ஒவ்வாமைகள்', 'एलर्जी'], meds: ['Important medicines', 'முக்கிய மருந்துகள்', 'ज़रूरी दवाएँ'],
    comm: ['How to communicate with me', 'என்னுடன் எப்படித் தொடர்பு கொள்வது', 'मुझसे कैसे बात करें'], econtact: ['Emergency contact details', 'அவசரத் தொடர்பு விவரம்', 'आपात संपर्क विवरण'], assist: ['Special assistance I need', 'எனக்குத் தேவையான சிறப்பு உதவி', 'मुझे चाहिए विशेष सहायता'],
    show_info: ['Show on screen', 'திரையில் காட்டு', 'स्क्रीन पर दिखाएँ'], erase: ['Erase this information', 'இத்தகவலை அழி', 'यह जानकारी मिटाएँ'],
    set_h: ['Accessibility settings', 'அணுகல் அமைப்புகள்', 'सुलभता सेटिंग्स'], site_lang: ['Page language', 'பக்க மொழி', 'पेज की भाषा'], large: ['Large text', 'பெரிய எழுத்து', 'बड़े अक्षर'], contrast: ['High contrast', 'உயர் மாறுபாடு', 'उच्च कंट्रास्ट'], motion: ['Reduce animation', 'அசைவைக் குறை', 'एनिमेशन कम करें'], simple: ['Simple mode', 'எளிய பயன்முறை', 'सरल मोड'], guide: ['Voice guidance', 'குரல் வழிகாட்டி', 'आवाज़ मार्गदर्शन'],
    close: ['Close', 'மூடு', 'बंद करें'], sos_say: ['Emergency actions. Press Call 112 for urgent help.', 'அவசர செயல்கள். உடனடி உதவிக்கு 112-ஐ அழை என்பதை அழுத்துங்கள்.', 'आपात विकल्प। तुरंत मदद के लिए 112 पर कॉल दबाएँ।']
  };
  const ui = () => (LANGS.includes(IA.prefs.lang) ? IA.prefs.lang : 'en');
  const tx = (k, v = {}) => L[k][LANGS.indexOf(ui())].replace(/\{(\w)\}/g, (_, x) => v[x]);

  const DEPWD = 'https://depwd.gov.in/en/others-helplines/';
  const TN = 'https://www.scd.tn.gov.in/';
  const EMERGENCY = [['112', 'n112', 'https://112.gov.in/about'], ['108', 'n108', 'https://nrtamils.tn.gov.in/en/services/ambulance-request/'], ['102', 'n102', 'https://india.gov.in/directory/helpline'], ['1098', 'n1098', DEPWD], ['181', 'n181', DEPWD]];
  const SUPPORT = [['14456', 'n14456', 'https://dot.gov.in/node/27839'], ['9415578606', 'nMob', DEPWD], ['18004250111', 'nTN', TN], ['9498345350', 'nVideo', TN]];

  /* icon, English, Tamil, Hindi */
  const PRESETS = [
    ['🆘', 'I need immediate help.', 'எனக்கு உடனடி உதவி தேவை.', 'मुझे तुरंत मदद चाहिए।'],
    ['🚑', 'Please call an ambulance.', 'தயவுசெய்து ஆம்புலன்ஸை அழையுங்கள்.', 'कृपया एम्बुलेंस बुलाएँ।'],
    ['👪', 'Please contact my family.', 'தயவுசெய்து என் குடும்பத்தினரைத் தொடர்பு கொள்ளுங்கள்.', 'कृपया मेरे परिवार से संपर्क करें।'],
    ['🤐', 'I cannot speak.', 'என்னால் பேச முடியாது.', 'मैं बोल नहीं सकता/सकती।'],
    ['🦻', 'I cannot hear.', 'என்னால் கேட்க முடியாது.', 'मैं सुन नहीं सकता/सकती।'],
    ['🦯', 'I cannot see.', 'என்னால் பார்க்க முடியாது.', 'मैं देख नहीं सकता/सकती।'],
    ['♿', 'I need wheelchair assistance.', 'எனக்குச் சக்கர நாற்காலி உதவி தேவை.', 'मुझे व्हीलचेयर सहायता चाहिए।'],
    ['🛡️', 'I need help finding a safe place.', 'பாதுகாப்பான இடத்தைக் கண்டுபிடிக்க எனக்கு உதவி தேவை.', 'सुरक्षित जगह ढूँढने में मेरी मदद करें।'],
    ['📍', 'I am lost.', 'நான் வழி தவறிவிட்டேன்.', 'मैं रास्ता भटक गया/गई हूँ।'],
    ['💬', 'I need assistance communicating.', 'தொடர்பு கொள்ள எனக்கு உதவி தேவை.', 'मुझे बात समझाने में मदद चाहिए।'],
    ['🏥', 'I am experiencing a medical emergency.', 'எனக்கு மருத்துவ அவசரநிலை ஏற்பட்டுள்ளது.', 'मुझे चिकित्सा आपात स्थिति है।'],
    ['📞', 'Please contact my emergency contact.', 'தயவுசெய்து என் அவசரத் தொடர்பு நபரை அழையுங்கள்.', 'कृपया मेरे आपात संपर्क को कॉल करें।']
  ];

  /* each guide: [title x3], numbers, [steps x3] */
  const GUIDES = [
    [['Medical emergency', 'மருத்துவ அவசரம்', 'चिकित्सा आपात स्थिति'], ['112', '108'], [
      ['Call 112 or 108 and follow what they tell you.', 'Stay with the person.', 'Do not give food or drink to someone who is not fully awake.'],
      ['112 அல்லது 108-ஐ அழைத்து அவர்கள் சொல்வதைச் செய்யுங்கள்.', 'நோயாளியுடன் இருங்கள்.', 'முழு நினைவு இல்லாதவருக்கு உணவோ நீரோ கொடுக்காதீர்கள்.'],
      ['112 या 108 पर कॉल करें और उनकी बात मानें।', 'व्यक्ति के साथ रहें।', 'जो पूरी तरह होश में न हो उसे खाना-पानी न दें।']]],
    [['Fire', 'தீ விபத்து', 'आग'], ['112', '101'], [
      ['Get out if you can. Do not use a lift.', 'Stay low under smoke.', 'If you cannot use stairs, go to a safe landing or room, close the door, call and say exactly where you are.'],
      ['முடிந்தால் வெளியேறுங்கள். மின்தூக்கியைப் பயன்படுத்தாதீர்கள்.', 'புகைக்குக் கீழே குனிந்து செல்லுங்கள்.', 'படிக்கட்டு பயன்படுத்த முடியாவிட்டால் பாதுகாப்பான இடத்தில் கதவை மூடி, அழைத்து இருக்கும் இடத்தைச் சொல்லுங்கள்.'],
      ['हो सके तो बाहर निकलें। लिफ़्ट न लें।', 'धुएँ से नीचे झुककर चलें।', 'सीढ़ी न उतर सकें तो सुरक्षित जगह में दरवाज़ा बंद करें, कॉल करके अपना स्थान बताएँ।']]],
    [['Road accident', 'சாலை விபத்து', 'सड़क दुर्घटना'], ['112', '108'], [
      ['Get to a safe spot away from traffic if you can.', 'Call 112 or 108.', 'Do not move an injured person unless there is immediate danger.'],
      ['முடிந்தால் வாகனங்களில் இருந்து விலகிப் பாதுகாப்பான இடத்திற்குச் செல்லுங்கள்.', '112 அல்லது 108-ஐ அழையுங்கள்.', 'உடனடி ஆபத்து இல்லாவிட்டால் காயமடைந்தவரை நகர்த்தாதீர்கள்.'],
      ['हो सके तो ट्रैफ़िक से दूर सुरक्षित जगह जाएँ।', '112 या 108 पर कॉल करें।', 'तुरंत ख़तरा न हो तो घायल को न हिलाएँ।']]],
    [['Getting lost', 'வழி தவறுதல்', 'रास्ता भटकना'], ['112'], [
      ['Stay in a bright, busy place.', 'Call a trusted contact and share your location.', 'Show the "I am lost" card to staff or police.'],
      ['வெளிச்சமான, மக்கள் உள்ள இடத்தில் இருங்கள்.', 'நம்பிக்கையானவரை அழைத்து இருப்பிடத்தைப் பகிருங்கள்.', '"வழி தவறிவிட்டேன்" அட்டையைப் பணியாளர் அல்லது காவலரிடம் காட்டுங்கள்.'],
      ['रोशनी और भीड़ वाली जगह पर रहें।', 'भरोसेमंद व्यक्ति को कॉल करें और स्थान भेजें।', '"मैं भटक गया हूँ" कार्ड कर्मचारी या पुलिस को दिखाएँ।']]],
    [['Personal safety threat', 'பாதுகாப்பு அச்சுறுத்தல்', 'सुरक्षा का ख़तरा'], ['112', '181', '1098'], [
      ['Move towards other people if it is safe.', 'Call 112. Women can call 181, children 1098.', 'Tell someone you trust where you are.'],
      ['பாதுகாப்பானால் மக்கள் இருக்கும் பக்கம் செல்லுங்கள்.', '112-ஐ அழையுங்கள். பெண்கள் 181, குழந்தைகள் 1098.', 'நம்பிக்கையானவரிடம் இருக்கும் இடத்தைச் சொல்லுங்கள்.'],
      ['सुरक्षित हो तो लोगों की ओर जाएँ।', '112 पर कॉल करें। महिलाएँ 181, बच्चे 1098।', 'किसी भरोसेमंद को अपना स्थान बताएँ।']]],
    [['Natural disaster', 'இயற்கைப் பேரிடர்', 'प्राकृतिक आपदा'], ['112', '1078'], [
      ['Follow official warnings and move when told.', 'Take medicines, documents, phone, charger and your aids.', 'Tell helpers early if you need help to leave.'],
      ['அதிகாரப்பூர்வ எச்சரிக்கைகளைப் பின்பற்றுங்கள்.', 'மருந்து, ஆவணங்கள், தொலைபேசி, சார்ஜர், உதவிக் கருவிகளை எடுங்கள்.', 'வெளியேற உதவி வேண்டுமானால் முன்கூட்டியே சொல்லுங்கள்.'],
      ['सरकारी चेतावनी मानें और कहने पर हटें।', 'दवाएँ, कागज़, फ़ोन, चार्जर और सहायक उपकरण साथ लें।', 'निकलने में मदद चाहिए तो पहले ही बताएँ।']]],
    [['Disability-related help', 'மாற்றுத்திறன் சார்ந்த உதவி', 'दिव्यांगता से जुड़ी सहायता'], ['14456'], [
      ['Show a message card that says what you need.', 'Ask helpers to check with you before moving you or your wheelchair or device.', 'For information, call 14456. In danger, call 112.'],
      ['உங்களுக்கு என்ன தேவை என்ற செய்தி அட்டையைக் காட்டுங்கள்.', 'உங்களையோ சக்கர நாற்காலியையோ நகர்த்தும் முன் கேட்கச் சொல்லுங்கள்.', 'தகவலுக்கு 14456. ஆபத்தில் 112.'],
      ['अपनी ज़रूरत वाला संदेश कार्ड दिखाएँ।', 'आपको या व्हीलचेयर को हिलाने से पहले पूछने को कहें।', 'जानकारी के लिए 14456। ख़तरे में 112।']]]
  ];

  /* ---------- device storage (same key as before, so saved contacts and messages are kept) ---------- */
  const ld = () => ({ contacts: [], msgs: [], primary: '', info: {}, guide: false, ...store.get('ia_life', {}) });
  const update = (fn) => { const s = ld(); fn(s); store.set('ia_life', s); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const primary = () => { const s = ld(); return s.contacts.find((c) => c.id === s.primary) || s.contacts[0] || null; };

  let sel = 'p0', msgLang = null, loc = '', manual = '', to = null, editC = null, editM = null;
  const allMsgs = () => [
    ...ld().msgs.slice().sort((a, b) => Number(!!b.pin) - Number(!!a.pin)).map((m) => ({ id: m.id, icon: m.pin ? '⭐' : '📝', title: m.title, en: m.en, ta: m.ta, hi: m.hi })),
    ...PRESETS.map(([icon, en, ta, hi], i) => ({ id: 'p' + i, icon, en, ta, hi }))
  ];
  const current = () => allMsgs().find((m) => m.id === sel) || allMsgs().find((m) => m.id === 'p0');
  const lang = () => msgLang || ui();
  const textOf = (m) => m[lang()] || m.en;
  const langOf = (m) => (m[lang()] ? lang() : 'en');
  const body = () => {
    const where = [manual.trim(), loc].filter(Boolean).join(' ');
    return textOf(current()) + (where ? `\n${L.loc_label[LANGS.indexOf(langOf(current()))]}: ${where}` : '');
  };
  const digits = (p) => p.replace(/[^\d+]/g, '');
  const waNum = (p) => { const d = p.replace(/\D/g, ''); return d.length === 10 ? '91' + d : d; };
  const smsUrl = (p) => `sms:${p ? digits(p) : ''}?body=${encodeURIComponent(body())}`;
  const waUrl = (p) => `https://wa.me/${p ? waNum(p) : ''}?text=${encodeURIComponent(body())}`;

  /* ---------- markup ---------- */
  const btn = (act, key, cls = 'ghost') => `<button type="button" class="btn ${cls}" data-act="${act}">${esc(tx(key))}</button>`;
  const sec = (id, key, inner) => `<section class="section em-panel" id="${id}" aria-labelledby="${id}T"><h2 id="${id}T" tabindex="-1">${esc(tx(key))}</h2>${inner}</section>`;
  const field = (id, label, attrs = '') => `<div class="field"><label for="${id}">${esc(label)}</label><input id="${id}" ${attrs} /></div>`;
  const numCard = ([n, k, src], urgent) => `<li class="em-num${urgent ? ' urgent' : ''}"><strong>${n}</strong><span>${esc(tx(k))}</span><a class="btn ${urgent ? 'em-call' : 'solid'}" href="tel:${n}">${esc(tx('call_name'))} <span class="sr">${n}</span></a><a class="meta" href="${src}" target="_blank" rel="noopener">${esc(tx('source'))}<span class="sr"> ${n}</span></a></li>`;
  const checks = () => [['large', IA.prefs.fontScale >= 1.25], ['contrast', IA.prefs.contrast], ['motion', IA.prefs.reduceMotion], ['simple', IA.prefs.simpleMode], ['guide', ld().guide]]
    .map(([k, on]) => `<label class="check"><input type="checkbox" data-set="${k}" ${on ? 'checked' : ''} /> <span>${esc(tx(k))}</span></label>`).join('');

  function build() {
    const info = ld().info;
    root.innerHTML = `
    <div class="notice warn" role="note"><strong>${esc(tx('warn_h'))}</strong> ${esc(tx('warn'))}</div>
    <section class="section em-hero" aria-label="SOS">
      <button type="button" class="em-sos" data-act="sos"><span>${tx('sos')}</span><small>${esc(tx('sos_sub'))}</small></button>
      <div class="em-quick">
        <a class="btn em-call large" href="tel:112">${esc(tx('call112'))}</a>${btn('goMsg', 'send_em', 'solid large')}${btn('locate', 'share_loc', 'ghost large')}${btn('goCon', 'trusted', 'ghost large')}${btn('goGuide', 'instructions', 'ghost large')}
      </div>
      <div id="emPrimary" class="em-primary"></div>
    </section>
    ${sec('emNums', 'emergency_h', `<ul class="em-nums">${EMERGENCY.map((x) => numCard(x, true)).join('')}</ul>
      <h3>${esc(tx('support_h'))}</h3><p class="meta">${esc(tx('support_note'))}</p><ul class="em-nums">${SUPPORT.map((x) => numCard(x, false)).join('')}</ul>
      <p class="meta">${esc(tx('checked', { d: VERIFIED }))}</p>`)}
    ${sec('emMsg', 'msgs_h', `<fieldset class="langseg"><legend>${esc(tx('msg_lang'))}</legend>${LANGS.map((l) => `<label><input type="radio" name="emLang" value="${l}" ${l === lang() ? 'checked' : ''} /> <span lang="${l}">${LANG_NAMES[l]}</span></label>`).join('')}</fieldset>
      <div class="aac-grid" id="emCards"></div>
      <div class="em-work"><h3>${esc(tx('chosen'))}</h3><p id="emShow" class="em-show has" role="status" aria-live="polite"></p>
        <div class="btn-row">${btn('speak', 'speak', 'solid large')}${btn('full', 'full', 'ghost large')}${btn('flash', 'flash', 'ghost large')}${btn('copy', 'copy', 'ghost large')}</div>
        <div class="field"><label for="emTo">${esc(tx('send_to'))}</label><select id="emTo"></select></div>
        <div class="btn-row"><a class="btn solid large" id="emSms">${tx('sms')}</a><a class="btn solid large" id="emWa" target="_blank" rel="noopener">${tx('wa')}</a>${btn('share', 'other', 'ghost large')}</div>
        <p class="meta">${esc(tx('not_sent'))}</p></div>`)}
    ${sec('emLoc', 'loc_h', `<div class="btn-row">${btn('locate', 'loc_get', 'solid')}${btn('unlocate', 'loc_remove')}</div><p id="emLocStatus" role="status" aria-live="polite"></p><p id="emLocLink"></p>${field('emManual', tx('loc_manual'), `maxlength="200" value="${esc(manual)}"`)}`)}
    ${sec('emModes', 'modes_h', `<div class="em-modes">
      <div><h3>🦻 ${esc(tx('m_hear'))}</h3><p class="em-extra">${esc(tx('m_hear_d'))}</p><div class="btn-row">${btn('full', 'full')}${btn('flash', 'flash')}</div><p><a href="https://islrtc.nic.in/" target="_blank" rel="noopener">${esc(tx('sign'))}</a></p><p><a href="https://wa.me/918929667579" target="_blank" rel="noopener">${esc(tx('relay'))}</a></p></div>
      <div><h3>🤐 ${esc(tx('m_speech'))}</h3><p class="em-extra">${esc(tx('m_speech_d'))}</p><div class="btn-row">${btn('speak', 'speak')}${btn('goOwn', 'own')}</div></div>
      <div><h3>🦯 ${esc(tx('m_see'))}</h3><p class="em-extra">${esc(tx('m_see_d'))}</p><div class="btn-row">${btn('readAll', 'read_aloud')}${btn('voice', 'voice')}</div></div>
      <div><h3>♿ ${esc(tx('m_move'))}</h3><p class="em-extra">${esc(tx('m_move_d'))}</p><div class="btn-row">${btn('voice', 'voice')}${btn('goCon', 'trusted')}</div></div>
    </div><p class="meta">${esc(tx('voice_hint'))}</p>`)}
    ${sec('emCon', 'trusted', `<p class="meta">${esc(tx('device'))}</p><form id="emConForm" class="inline-form">${field('emConName', tx('name'), 'maxlength="60" required autocomplete="off"')}${field('emConPhone', tx('phone'), 'type="tel" maxlength="20" required autocomplete="off"')}<button class="btn solid" type="submit" id="emConSave"></button>${btn('cancelC', 'cancel')}</form><ul id="emConList" class="adm-list"></ul>`)}
    ${sec('emMy', 'my_h', `<form id="emMyForm" class="inline-form">${field('emMyTitle', tx('title'), 'maxlength="60" required')}${field('emMyEn', tx('in_en'), 'maxlength="200" required lang="en"')}${field('emMyTa', tx('in_ta'), 'maxlength="200" lang="ta"')}${field('emMyHi', tx('in_hi'), 'maxlength="200" lang="hi"')}<label class="check"><input type="checkbox" id="emMyPin" /> <span>${esc(tx('pin'))}</span></label><button class="btn solid" type="submit" id="emMySave"></button>${btn('cancelM', 'cancel')}</form><ul id="emMyList" class="adm-list"></ul>`)}
    ${sec('emInfo', 'info_h', `<p class="meta">${esc(tx('device'))}</p><form id="emInfoForm">${['notes', 'allergies', 'meds', 'comm', 'econtact', 'assist'].map((k) => `<div class="field"><label for="emI_${k}">${esc(tx(k))}</label><textarea id="emI_${k}" data-info="${k}" rows="2" maxlength="600">${esc(info[k] || '')}</textarea></div>`).join('')}<div class="btn-row"><button class="btn solid" type="submit">${esc(tx('save'))}</button>${btn('showInfo', 'show_info')}${btn('erase', 'erase')}</div></form>`)}
    ${sec('emGuide', 'instructions', GUIDES.map(([title, nums, steps], i) => `<details class="em-guide"><summary>${esc(title[LANGS.indexOf(ui())])}</summary><ol>${steps[LANGS.indexOf(ui())].map((x) => `<li>${esc(x)}</li>`).join('')}</ol><div class="btn-row">${nums.map((n) => `<a class="btn solid" href="tel:${n}">${esc(tx('call_name'))} ${n}</a>`).join('')}<button type="button" class="btn ghost" data-act="readGuide" data-i="${i}">${esc(tx('read_aloud'))}</button></div></details>`).join(''))}
    ${sec('emSet', 'set_h', `<div class="field"><label for="emSiteLang">${esc(tx('site_lang'))}</label><select id="emSiteLang">${LANGS.map((l) => `<option value="${l}" ${l === ui() ? 'selected' : ''}>${LANG_NAMES[l]}</option>`).join('')}</select></div><div class="em-checks" id="emChecks">${checks()}</div>`)}`;
    paint();
  }

  function paint() {
    const s = ld(), p = primary(), m = current();
    $('#emCards').innerHTML = allMsgs().map((x) => `<button type="button" class="aac-card" data-act="pick" data-id="${x.id}" aria-pressed="${x.id === m.id}"><span class="em" aria-hidden="true">${x.icon}</span><span lang="${langOf(x)}">${esc(x.title || textOf(x))}</span></button>`).join('');
    $('#emPrimary').innerHTML = p ? `<p><strong>${esc(tx('primary_is'))}:</strong> ${esc(p.name)} (${esc(p.phone)})</p><a class="btn solid" href="tel:${digits(p.phone)}">${esc(tx('call_name'))} ${esc(p.name)}</a>` : `<p>${esc(tx('no_primary'))}</p>`;
    if (to === null || (to && !s.contacts.some((c) => c.id === to))) to = p ? p.id : '';
    $('#emTo').innerHTML = s.contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${esc(c.phone)})</option>`).join('') + `<option value="">${esc(tx('choose_in_app'))}</option>`;
    $('#emTo').value = to;
    $('#emConList').innerHTML = s.contacts.length ? s.contacts.map((c) => `<li><span><strong>${esc(c.name)}</strong> ${esc(c.phone)}${p && p.id === c.id ? ` ⭐ ${esc(tx('primary_is'))}` : ''}</span> <span class="btn-row"><a class="btn solid" href="tel:${digits(c.phone)}">${esc(tx('call_name'))}<span class="sr"> ${esc(c.name)}</span></a>${p && p.id === c.id ? '' : rowBtn('prim', c.id, 'make_primary', c.name)}${rowBtn('editC', c.id, 'edit', c.name)}${rowBtn('delC', c.id, 'del', c.name)}</span></li>`).join('') : `<li>${esc(tx('none'))}</li>`;
    $('#emMyList').innerHTML = s.msgs.length ? s.msgs.map((x) => `<li><span>${x.pin ? '⭐ ' : ''}<strong>${esc(x.title || x.en)}</strong> ${x.title ? esc(x.en) : ''}</span> <span class="btn-row">${rowBtn('editM', x.id, 'edit', x.title || x.en)}${rowBtn('delM', x.id, 'del', x.title || x.en)}</span></li>`).join('') : `<li>${esc(tx('none'))}</li>`;
    $('#emConSave').textContent = tx(editC ? 'save' : 'add'); $('#emMySave').textContent = tx(editM ? 'save' : 'add');
    $('[data-act=cancelC]').hidden = !editC; $('[data-act=cancelM]').hidden = !editM;
    $('#emLocLink').innerHTML = loc ? `<a href="${esc(loc)}" target="_blank" rel="noopener">${esc(loc)}</a>` : '';
    links();
  }
  const rowBtn = (act, id, key, name) => `<button type="button" class="btn ghost" data-act="${act}" data-id="${esc(id)}">${esc(tx(key))}<span class="sr"> ${esc(name)}</span></button>`;

  // SMS and WhatsApp are real links, rebuilt whenever the message, recipient or location changes (no pop-up blocking).
  function links() {
    const c = ld().contacts.find((x) => x.id === to), m = current();
    $('#emShow').textContent = body(); $('#emShow').lang = langOf(m);
    $('#emSms').href = smsUrl(c && c.phone); $('#emWa').href = waUrl(c && c.phone);
  }

  /* ---------- actions ---------- */
  const say = (text, l) => IA.speak(text, tx('msgs_h'), l || ui());
  const guideSay = (text, l) => { if (ld().guide) say(text, l); };
  const goto = (id) => { const el = $('#' + id + 'T'); el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); };
  function dialog(html, label, cls) {
    const d = document.createElement('dialog'); d.className = 'dlg wide ' + (cls || ''); d.setAttribute('aria-label', label);
    d.innerHTML = `${html}<div class="btn-row"><button type="button" class="btn ghost large" data-x>${esc(tx('close'))}</button></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); IA.stopSpeaking(); });
    d.showModal(); return d;
  }
  const full = () => dialog(`<p class="em-huge" lang="${langOf(current())}">${esc(textOf(current()))}</p>`, tx('chosen'), 'em-dlg');
  function sos() {
    const p = primary();
    const d = dialog(`<h2>${esc(tx('sos_sub'))}</h2><div class="em-sos-actions"><a class="btn em-call large" href="tel:112" autofocus>${esc(tx('call112'))}</a>${p ? `<a class="btn solid large" href="tel:${digits(p.phone)}">${esc(tx('call_name'))} ${esc(p.name)}</a>` : ''}<a class="btn solid large" href="${esc(smsUrl(p && p.phone))}">${tx('sms')}: ${esc(tx('send_em'))}</a><a class="btn solid large" href="${esc(waUrl(p && p.phone))}" target="_blank" rel="noopener">${tx('wa')}</a><button type="button" class="btn ghost large" data-full>${esc(tx('full'))}</button></div><p class="em-sos-msg">${esc(body())}</p><p class="meta">${esc(tx('confirm_note'))}</p>`, tx('sos_sub'), 'em-sos-dlg');
    d.querySelector('[data-full]').addEventListener('click', () => { d.close(); full(); });
    guideSay(tx('sos_say'));
  }
  function locate() {
    goto('emLoc');
    const st = $('#emLocStatus');
    if (!navigator.geolocation) { st.textContent = tx('loc_fail'); $('#emManual').focus(); return; }
    st.textContent = tx('loc_wait');
    navigator.geolocation.getCurrentPosition((p) => {
      loc = `https://www.google.com/maps?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`;
      st.textContent = tx('loc_ok'); paint(); guideSay(tx('loc_ok'));
    }, (err) => { st.textContent = tx(err.code === 1 ? 'loc_denied' : 'loc_fail'); $('#emManual').focus(); guideSay(st.textContent); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }
  async function copy() {
    try { await navigator.clipboard.writeText(body()); toast(tx('copied')); } catch { toast(tx('copy_fail')); }
  }
  async function share() {
    if (!navigator.share) return copy();
    try { await navigator.share({ text: body() }); } catch { /* cancelled by the person */ }
  }
  const readGuide = (i) => say([GUIDES[i][0][LANGS.indexOf(ui())], ...GUIDES[i][2][LANGS.indexOf(ui())]].join('. '));

  const ACT = {
    sos, locate, copy, share, full, goMsg: () => goto('emMsg'), goCon: () => goto('emCon'), goGuide: () => goto('emGuide'),
    goOwn: () => $('#emMyTitle').focus(),
    pick: (b) => { sel = b.dataset.id; paint(); const n = root.querySelector(`[data-act=pick][data-id="${sel}"]`); if (n) n.focus(); guideSay(textOf(current()), langOf(current())); },
    speak: () => say(textOf(current()), langOf(current())),
    flash: () => IA.alertUser(textOf(current()), { force: true }),
    unlocate: () => { loc = ''; manual = ''; $('#emManual').value = ''; $('#emLocStatus').textContent = ''; paint(); },
    readAll: () => say(`${tx('warn_h')} ${tx('warn')} ${tx('sos_say')}`),
    readGuide: (b) => readGuide(+b.dataset.i),
    voice: () => $('#voiceBtn').click(),
    prim: (b) => { update((s) => { s.primary = b.dataset.id; }); to = b.dataset.id; paint(); toast(tx('saved')); },
    editC: (b) => { const c = ld().contacts.find((x) => x.id === b.dataset.id); editC = c.id; $('#emConName').value = c.name; $('#emConPhone').value = c.phone; paint(); $('#emConName').focus(); },
    cancelC: () => { editC = null; $('#emConForm').reset(); paint(); },
    delC: async (b) => { const c = ld().contacts.find((x) => x.id === b.dataset.id); if (!(await IA.confirmDlg(tx('del_q', { n: c.name })))) return; update((s) => { s.contacts = s.contacts.filter((x) => x.id !== c.id); if (s.primary === c.id) s.primary = ''; }); if (editC === c.id) ACT.cancelC(); else paint(); },
    editM: (b) => { const m = ld().msgs.find((x) => x.id === b.dataset.id); editM = m.id; $('#emMyTitle').value = m.title || m.en.slice(0, 60); $('#emMyEn').value = m.en; $('#emMyTa').value = m.ta || ''; $('#emMyHi').value = m.hi || ''; $('#emMyPin').checked = !!m.pin; paint(); $('#emMyTitle').focus(); },
    cancelM: () => { editM = null; $('#emMyForm').reset(); paint(); },
    delM: async (b) => { const m = ld().msgs.find((x) => x.id === b.dataset.id); if (!(await IA.confirmDlg(tx('del_q', { n: m.title || m.en })))) return; update((s) => { s.msgs = s.msgs.filter((x) => x.id !== m.id); }); if (editM === m.id) ACT.cancelM(); else paint(); },
    showInfo: () => { const rows = [...root.querySelectorAll('[data-info]')].filter((f) => f.value.trim()).map((f) => `<dt>${esc(tx(f.dataset.info))}</dt><dd>${esc(f.value)}</dd>`).join(''); dialog(`<h2>${esc(tx('info_h'))}</h2>${rows ? `<dl class="em-info">${rows}</dl>` : `<p>${esc(tx('none'))}</p>`}`, tx('info_h'), 'em-dlg'); },
    erase: async () => { if (!(await IA.confirmDlg(tx('del_q', { n: tx('info_h') })))) return; update((s) => { s.info = {}; }); root.querySelectorAll('[data-info]').forEach((f) => { f.value = ''; }); }
  };

  root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act](b); });
  root.addEventListener('input', (e) => { if (e.target.id === 'emManual') { manual = e.target.value; links(); } });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.name === 'emLang') { msgLang = el.value; paint(); }
    if (el.id === 'emTo') { to = el.value; links(); }
    if (el.id === 'emSiteLang') { msgLang = null; const main = $('#langSel'); main.value = el.value; main.dispatchEvent(new Event('change')); $('#emSiteLang').focus(); }
    if (el.dataset.set) {
      const k = el.dataset.set;
      if (k === 'guide') { update((s) => { s.guide = el.checked; }); if (el.checked) say(tx('sos_say')); return; }
      if (k === 'large') IA.prefs.fontScale = el.checked ? 1.3 : 1;
      else IA.prefs[{ contrast: 'contrast', motion: 'reduceMotion', simple: 'simpleMode' }[k]] = el.checked;
      IA.savePrefs();
    }
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'emConForm') {
      const name = $('#emConName').value.trim(), phone = $('#emConPhone').value.trim();
      if (!name || !/^\+?[0-9 ()-]{3,18}$/.test(phone) || phone.replace(/\D/g, '').length < 3) { toast(tx('bad_phone')); $('#emConPhone').focus(); return; }
      if (!editC && ld().contacts.length >= 10) { toast(tx('max')); return; }
      update((s) => { const c = s.contacts.find((x) => x.id === editC); if (c) Object.assign(c, { name, phone }); else s.contacts.push({ id: uid(), name, phone }); });
      editC = null; e.target.reset(); paint(); toast(tx('saved'));
    } else if (e.target.id === 'emMyForm') {
      const v = (id) => $(id).value.trim();
      const m = { title: v('#emMyTitle'), en: v('#emMyEn'), ta: v('#emMyTa'), hi: v('#emMyHi'), pin: $('#emMyPin').checked };
      if (!m.title || !m.en) return;
      if (!editM && ld().msgs.length >= 20) { toast(tx('max')); return; }
      update((s) => { const x = s.msgs.find((y) => y.id === editM); if (x) Object.assign(x, m); else s.msgs.push({ id: uid(), ...m }); });
      editM = null; e.target.reset(); paint(); toast(tx('saved'));
    } else {
      update((s) => { s.info = {}; root.querySelectorAll('[data-info]').forEach((f) => { s.info[f.dataset.info] = f.value.trim(); }); });
      toast(tx('saved'));
    }
  });

  /* Voice commands on this page (called from app.js before its general rules). Returns true when handled. */
  IA.emergencyVoice = (text) => {
    if (IA.view !== 'emergency') return false;
    if (/\b(sos|help me|call (112|one one two|emergency|for help))\b/.test(text)) sos(); // shows the Call 112 button; the person presses it
    else if (/\b(speak|say) (the )?message\b/.test(text)) ACT.speak();
    else if (/\bfull ?screen\b/.test(text)) full();
    else if (/\b(share|get)( my)? location\b/.test(text)) locate();
    else if (/\bread (the )?instructions\b/.test(text)) say(GUIDES.map((g) => [g[0][LANGS.indexOf(ui())], ...g[2][LANGS.indexOf(ui())]].join('. ')).join('. '));
    else return false;
    return true;
  };

  // The checkboxes mirror the site-wide settings, which can also change from the header or Settings page.
  document.addEventListener('ia:prefs', () => { const box = $('#emChecks'); if (box) { const f = box.contains(document.activeElement) ? document.activeElement.dataset.set : null; box.innerHTML = checks(); if (f) box.querySelector(`[data-set=${f}]`).focus(); } });
  document.addEventListener('ia:view', (e) => { if (e.detail === 'emergency') paint(); });
  document.addEventListener('ia:lang', build);
  build();
})();
