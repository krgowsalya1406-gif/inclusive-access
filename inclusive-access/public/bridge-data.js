/* Communication Bridge: the built-in picture cards, building words, profiles and sentence-suggestion rules.
   Every card has a name and a full sentence in English, Tamil and Hindi: [en, ta, hi].
   The Tamil and Hindi wording was written with AI help and still needs review by native speakers before wide use.
   Nothing here is machine-generated at run time: suggestions come from the fixed rules at the bottom of this file. */
(() => {
  const cards = [];
  const C = (id, cat, icon, l, s, extra) => cards.push({ id, cat, icon, l, s, ...(extra || {}) });

  /* ---- Basic Needs ---- */
  C('water', 'needs', '💧', ['Water', 'தண்ணீர்', 'पानी'], ['I need water.', 'எனக்குத் தண்ணீர் வேண்டும்.', 'मुझे पानी चाहिए।']);
  C('food', 'needs', '🍚', ['Food', 'உணவு', 'खाना'], ['I would like some food.', 'எனக்கு உணவு வேண்டும்.', 'मुझे खाना चाहिए।']);
  C('toilet', 'needs', '🚻', ['Toilet', 'கழிவறை', 'शौचालय'], ['I need to use the toilet.', 'நான் கழிவறைக்குச் செல்ல வேண்டும்.', 'मुझे शौचालय जाना है।']);
  C('help', 'needs', '🆘', ['Help', 'உதவி', 'मदद'], ['Please help me.', 'தயவுசெய்து எனக்கு உதவுங்கள்.', 'कृपया मेरी मदद कीजिए।']);
  C('medicine', 'needs', '💊', ['Medicine', 'மருந்து', 'दवा'], ['I need my medicine.', 'எனக்கு என் மருந்து வேண்டும்.', 'मुझे मेरी दवा चाहिए।']);
  C('pain', 'needs', '😣', ['Pain', 'வலி', 'दर्द'], ['I am in pain.', 'எனக்கு வலிக்கிறது.', 'मुझे दर्द हो रहा है।']);
  C('rest', 'needs', '🛋️', ['Rest', 'ஓய்வு', 'आराम'], ['I want to rest.', 'நான் ஓய்வெடுக்க வேண்டும்.', 'मुझे आराम करना है।']);
  C('sleep', 'needs', '🛏️', ['Sleep', 'தூக்கம்', 'नींद'], ['I want to sleep.', 'நான் தூங்க வேண்டும்.', 'मुझे सोना है।']);
  C('bathroom', 'needs', '🚿', ['Bathroom', 'குளியலறை', 'बाथरूम'], ['I need the bathroom.', 'எனக்குக் குளியலறை வேண்டும்.', 'मुझे बाथरूम जाना है।']);
  C('hungry', 'needs', '🍽️', ['Hungry', 'பசி', 'भूख'], ['I am hungry.', 'எனக்குப் பசிக்கிறது.', 'मुझे भूख लगी है।']);
  C('thirsty', 'needs', '🥤', ['Thirsty', 'தாகம்', 'प्यास'], ['I am thirsty.', 'எனக்குத் தாகமாக இருக்கிறது.', 'मुझे प्यास लगी है।']);

  /* ---- Feelings ---- */
  C('happy', 'feelings', '😊', ['Happy', 'மகிழ்ச்சி', 'खुश'], ['I am happy.', 'நான் மகிழ்ச்சியாக இருக்கிறேன்.', 'मैं खुश हूँ।']);
  C('sad', 'feelings', '😢', ['Sad', 'வருத்தம்', 'उदास'], ['I feel sad.', 'எனக்கு வருத்தமாக இருக்கிறது.', 'मुझे उदासी महसूस हो रही है।']);
  C('angry', 'feelings', '😠', ['Angry', 'கோபம்', 'गुस्सा'], ['I am angry.', 'எனக்குக் கோபமாக இருக்கிறது.', 'मुझे गुस्सा आ रहा है।']);
  C('scared', 'feelings', '😨', ['Scared', 'பயம்', 'डर'], ['I am scared.', 'எனக்குப் பயமாக இருக்கிறது.', 'मुझे डर लग रहा है।']);
  C('tired', 'feelings', '😴', ['Tired', 'சோர்வு', 'थकान'], ['I am tired.', 'எனக்குச் சோர்வாக இருக்கிறது.', 'मुझे थकान हो रही है।']);
  C('excited', 'feelings', '🤩', ['Excited', 'உற்சாகம்', 'उत्साहित'], ['I am excited.', 'நான் மிகுந்த உற்சாகத்தில் இருக்கிறேன்.', 'मैं बहुत उत्साहित हूँ।']);
  C('worried', 'feelings', '😟', ['Worried', 'கவலை', 'चिंता'], ['I am worried.', 'எனக்குக் கவலையாக இருக்கிறது.', 'मुझे चिंता हो रही है।']);
  C('comfortable', 'feelings', '😌', ['Comfortable', 'வசதி', 'आरामदायक'], ['I am comfortable.', 'எனக்கு வசதியாக இருக்கிறது.', 'मुझे आराम महसूस हो रहा है।']);
  C('uncomfortable', 'feelings', '😖', ['Uncomfortable', 'அசௌகரியம்', 'असहज'], ['I am uncomfortable.', 'எனக்கு அசௌகரியமாக இருக்கிறது.', 'मुझे असहजता महसूस हो रही है।']);
  C('cold', 'feelings', '🥶', ['Cold', 'குளிர்', 'ठंड'], ['I am cold.', 'எனக்குக் குளிர்கிறது.', 'मुझे ठंड लग रही है।']);
  C('hot', 'feelings', '🥵', ['Hot', 'வெப்பம்', 'गर्मी'], ['I am hot.', 'எனக்கு வெப்பமாக இருக்கிறது.', 'मुझे गर्मी लग रही है।']);

  /* ---- Questions ---- */
  C('what', 'questions', '❓', ['What?', 'என்ன?', 'क्या?'], ['What?', 'என்ன?', 'क्या?']);
  C('where', 'questions', '📍', ['Where?', 'எங்கே?', 'कहाँ?'], ['Where?', 'எங்கே?', 'कहाँ?']);
  C('when', 'questions', '🕒', ['When?', 'எப்போது?', 'कब?'], ['When?', 'எப்போது?', 'कब?']);
  C('why', 'questions', '🤔', ['Why?', 'ஏன்?', 'क्यों?'], ['Why?', 'ஏன்?', 'क्यों?']);
  C('canhelp', 'questions', '🙋', ['Can you help me?', 'உதவ முடியுமா?', 'क्या आप मदद करेंगे?'], ['Can you help me?', 'எனக்கு உதவ முடியுமா?', 'क्या आप मेरी मदद कर सकते हैं?']);
  C('happened', 'questions', '😮', ['What happened?', 'என்ன நடந்தது?', 'क्या हुआ?'], ['What happened?', 'என்ன நடந்தது?', 'क्या हुआ?']);
  C('repeat', 'questions', '🔁', ['Say again', 'மீண்டும்', 'दोहराइए'], ['Can you repeat that?', 'மீண்டும் சொல்ல முடியுமா?', 'क्या आप दोहरा सकते हैं?']);
  C('wheretoilet', 'questions', '🚻', ['Where is the toilet?', 'கழிவறை எங்கே?', 'शौचालय कहाँ है?'], ['Where is the toilet?', 'கழிவறை எங்கே இருக்கிறது?', 'शौचालय कहाँ है?']);
  C('howmuch', 'questions', '💰', ['How much?', 'விலை?', 'कितना?'], ['How much does this cost?', 'இதன் விலை என்ன?', 'यह कितने का है?']);
  C('slowly', 'questions', '🐢', ['Slowly', 'மெதுவாக', 'धीरे'], ['Please speak slowly.', 'தயவுசெய்து மெதுவாகப் பேசுங்கள்.', 'कृपया धीरे बोलिए।']);
  C('notunderstand', 'questions', '🤷', ['Do not understand', 'புரியவில்லை', 'समझ नहीं आया'], ['I do not understand.', 'எனக்குப் புரியவில்லை.', 'मुझे समझ नहीं आया।']);
  C('time', 'questions', '⏰', ['Time?', 'நேரம்?', 'समय?'], ['What time is it?', 'இப்போது மணி என்ன?', 'अभी क्या समय हुआ है?']);

  /* ---- Polite Words ---- */
  C('please', 'polite', '🤝', ['Please', 'தயவுசெய்து', 'कृपया'], ['Please.', 'தயவுசெய்து.', 'कृपया।']);
  C('thanks', 'polite', '🙏', ['Thank you', 'நன்றி', 'धन्यवाद'], ['Thank you.', 'நன்றி.', 'धन्यवाद।']);
  C('sorry', 'polite', '😔', ['Sorry', 'மன்னிக்கவும்', 'माफ़ कीजिए'], ['Sorry.', 'மன்னிக்கவும்.', 'क्षमा कीजिए।']);
  C('excuse', 'polite', '🙇', ['Excuse me', 'ஒரு நிமிடம்', 'सुनिए'], ['Excuse me.', 'மன்னிக்கவும், ஒரு நிமிடம்.', 'सुनिए, माफ़ कीजिए।']);
  C('yes', 'polite', '👍', ['Yes', 'ஆம்', 'हाँ'], ['Yes.', 'ஆம்.', 'हाँ।']);
  C('no', 'polite', '👎', ['No', 'இல்லை', 'नहीं'], ['No.', 'இல்லை.', 'नहीं।']);
  C('okay', 'polite', '👌', ['Okay', 'சரி', 'ठीक है'], ['Okay.', 'சரி.', 'ठीक है।']);

  /* ---- Medical Communication ---- */
  C('notwell', 'medical', '🤒', ['Not feeling well', 'உடல்நலமில்லை', 'तबीयत ठीक नहीं'], ['I am not feeling well.', 'எனக்கு உடல்நிலை சரியில்லை.', 'मेरी तबीयत ठीक नहीं है।']);
  C('doctor', 'medical', '🧑‍⚕️', ['I need a doctor', 'மருத்துவர் வேண்டும்', 'डॉक्टर चाहिए'], ['I need a doctor.', 'எனக்கு மருத்துவர் வேண்டும்.', 'मुझे डॉक्टर की ज़रूरत है।']);
  C('headache', 'medical', '🤕', ['Headache', 'தலைவலி', 'सिरदर्द'], ['I have a headache.', 'எனக்குத் தலைவலி.', 'मुझे सिरदर्द है।']);
  C('painx', 'medical', '⚠️', ['I am in pain', 'வலி இருக்கிறது', 'दर्द हो रहा है'], ['I am experiencing pain.', 'எனக்கு வலி இருக்கிறது.', 'मुझे दर्द हो रहा है।']);
  C('medneed', 'medical', '💊', ['My medicine', 'என் மருந்து', 'मेरी दवा'], ['I need my medicine.', 'எனக்கு என் மருந்து வேண்டும்.', 'मुझे मेरी दवा चाहिए।']);
  C('ambulance', 'medical', '🚑', ['Call an ambulance', 'ஆம்புலன்ஸ்', 'एम्बुलेंस'], ['Please call an ambulance.', 'தயவுசெய்து ஆம்புலன்ஸை அழையுங்கள்.', 'कृपया एम्बुलेंस बुलाइए।']);
  C('medassist', 'medical', '🩺', ['Medical help', 'மருத்துவ உதவி', 'चिकित्सा सहायता'], ['I need medical assistance.', 'எனக்கு மருத்துவ உதவி தேவை.', 'मुझे चिकित्सा सहायता चाहिए।']);

  /* ---- Social Communication ---- */
  C('hello', 'social', '👋', ['Hello', 'வணக்கம்', 'नमस्ते'], ['Hello.', 'வணக்கம்.', 'नमस्ते।']);
  C('goodbye', 'social', '🖐️', ['Goodbye', 'போய் வருகிறேன்', 'अलविदा'], ['Goodbye.', 'போய் வருகிறேன்.', 'अलविदा।']);
  C('myname', 'social', '🪪', ['My name is…', 'என் பெயர்…', 'मेरा नाम…'], ['My name is ', 'என் பெயர் ', 'मेरा नाम '], { open: true });
  C('wanttalk', 'social', '💬', ['I want to talk', 'பேச வேண்டும்', 'बात करनी है'], ['I want to talk.', 'நான் பேச விரும்புகிறேன்.', 'मुझे बात करनी है।']);
  C('sometime', 'social', '⏳', ['I need some time', 'நேரம் வேண்டும்', 'थोड़ा समय'], ['I need some time.', 'எனக்குச் சிறிது நேரம் வேண்டும்.', 'मुझे थोड़ा समय चाहिए।']);
  C('wait', 'social', '✋', ['Please wait', 'காத்திருங்கள்', 'प्रतीक्षा करें'], ['Please wait.', 'தயவுசெய்து காத்திருங்கள்.', 'कृपया प्रतीक्षा कीजिए।']);
  C('gohome', 'social', '🏠', ['Go home', 'வீட்டிற்கு', 'घर जाना'], ['I want to go home.', 'நான் வீட்டிற்குப் போக வேண்டும்.', 'मुझे घर जाना है।']);
  C('cannotspeak', 'social', '🤐', ['I cannot speak', 'பேச முடியாது', 'बोल नहीं सकता'], ['I cannot speak.', 'என்னால் பேச முடியாது.', 'मेरे लिए बोलना संभव नहीं है।']);
  C('contactfamily', 'social', '👨‍👩‍👧', ['Contact my family', 'குடும்பத்தினர்', 'मेरा परिवार'], ['Please contact my family.', 'தயவுசெய்து என் குடும்பத்தினரைத் தொடர்பு கொள்ளுங்கள்.', 'कृपया मेरे परिवार से संपर्क कीजिए।']);
  C('unsafe', 'social', '🛡️', ['I do not feel safe', 'பாதுகாப்பில்லை', 'सुरक्षित नहीं'], ['I do not feel safe.', 'எனக்குப் பாதுகாப்பாக இல்லை.', 'मुझे सुरक्षित महसूस नहीं हो रहा है।']);

  /* ---- School / College ---- */
  C('explain', 'school', '📖', ['Explain again', 'மீண்டும் விளக்கவும்', 'फिर समझाइए'], ['Please explain again.', 'தயவுசெய்து மீண்டும் விளக்குங்கள்.', 'कृपया फिर से समझाइए।']);
  C('question', 'school', '🙋', ['I have a question', 'கேள்வி உள்ளது', 'मेरा प्रश्न है'], ['I have a question.', 'எனக்கு ஒரு கேள்வி இருக்கிறது.', 'मेरा एक प्रश्न है।']);
  C('writedown', 'school', '✏️', ['Write it down', 'எழுதிக் காட்டுங்கள்', 'लिखकर दिखाइए'], ['Please write it down.', 'தயவுசெய்து எழுதிக் காட்டுங்கள்.', 'कृपया इसे लिखकर दिखाइए।']);
  C('moretime', 'school', '🕰️', ['I need more time', 'இன்னும் நேரம்', 'और समय'], ['I need more time.', 'எனக்கு இன்னும் நேரம் வேண்டும்.', 'मुझे और समय चाहिए।']);
  C('mayigo', 'school', '🚪', ['May I go out?', 'வெளியே போகலாமா?', 'बाहर जा सकता हूँ?'], ['May I go to the toilet?', 'நான் கழிவறைக்குச் செல்லலாமா?', 'क्या मुझे शौचालय जाने की अनुमति है?']);
  C('helpthis', 'school', '🧩', ['Help with this', 'இதில் உதவி', 'इसमें मदद'], ['I need help with this.', 'இதில் எனக்கு உதவி வேண்டும்.', 'इसमें मुझे मदद चाहिए।']);

  /* ---- Travel ---- */
  C('busstop', 'travel', '🚌', ['Bus stop', 'பேருந்து நிறுத்தம்', 'बस स्टॉप'], ['Where is the bus stop?', 'பேருந்து நிறுத்தம் எங்கே?', 'बस स्टॉप कहाँ है?']);
  C('station', 'travel', '🚆', ['Railway station', 'ரயில் நிலையம்', 'रेलवे स्टेशन'], ['Where is the railway station?', 'ரயில் நிலையம் எங்கே?', 'रेलवे स्टेशन कहाँ है?']);
  C('fare', 'travel', '🎫', ['Fare', 'கட்டணம்', 'किराया'], ['How much is the fare?', 'கட்டணம் எவ்வளவு?', 'किराया कितना है?']);
  C('showway', 'travel', '🧭', ['Show me the way', 'வழி காட்டுங்கள்', 'रास्ता बताइए'], ['Please show me the way.', 'தயவுசெய்து வழி காட்டுங்கள்.', 'कृपया रास्ता बताइए।']);
  C('stay', 'travel', '🏨', ['Place to stay', 'தங்க இடம்', 'रहने की जगह'], ['I need a place to stay.', 'நான் தங்குவதற்கு இடம் வேண்டும்.', 'मुझे रहने की जगह चाहिए।']);
  C('lost', 'travel', '🗺️', ['I am lost', 'வழி தவறினேன்', 'रास्ता नहीं मिल रहा'], ['I am lost.', 'நான் வழி தவறிவிட்டேன்.', 'मुझे रास्ता नहीं मिल रहा है।']);
  C('whereeat', 'travel', '🍛', ['Where to eat', 'எங்கே சாப்பிட', 'कहाँ खाएँ'], ['Where can I eat?', 'நான் எங்கே சாப்பிடலாம்?', 'यहाँ खाना कहाँ मिलेगा?']);

  /* ---- Words for building a sentence: [en, ta, hi] ---- */
  const words = [];
  const W = (id, icon, l, w) => words.push({ id, cat: 'words', icon, l, w });
  W('i', '🙋', ['I', 'நான்', 'मैं'], ['I', 'நான்', 'मैं']);
  W('you', '🫵', ['You', 'நீங்கள்', 'आप'], ['you', 'நீங்கள்', 'आप']);
  W('want', '🤲', ['Want', 'வேண்டும்', 'चाहिए'], ['want', 'வேண்டும்', 'चाहिए']);
  W('need', '☝️', ['Need', 'தேவை', 'ज़रूरत'], ['need', 'தேவை', 'ज़रूरत']);
  W('feel', '💓', ['Feel', 'உணர்கிறேன்', 'महसूस'], ['feel', 'உணர்கிறேன்', 'महसूस']);
  W('go', '🚶', ['Go', 'போ', 'जाना'], ['go', 'போ', 'जाना']);
  W('home', '🏠', ['Home', 'வீடு', 'घर'], ['home', 'வீடு', 'घर']);
  W('help', '🆘', ['Help', 'உதவி', 'मदद'], ['help', 'உதவி', 'मदद']);
  W('please', '🤝', ['Please', 'தயவுசெய்து', 'कृपया'], ['please', 'தயவுசெய்து', 'कृपया']);
  W('water', '💧', ['Water', 'தண்ணீர்', 'पानी'], ['water', 'தண்ணீர்', 'पानी']);
  W('food', '🍚', ['Food', 'உணவு', 'खाना'], ['food', 'உணவு', 'खाना']);
  W('medicine', '💊', ['Medicine', 'மருந்து', 'दवा'], ['medicine', 'மருந்து', 'दवा']);
  W('doctor', '🧑‍⚕️', ['Doctor', 'மருத்துவர்', 'डॉक्टर'], ['doctor', 'மருத்துவர்', 'डॉक्टर']);
  W('rest', '🛋️', ['Rest', 'ஓய்வு', 'आराम'], ['rest', 'ஓய்வு', 'आराम']);
  W('toilet', '🚻', ['Toilet', 'கழிவறை', 'शौचालय'], ['toilet', 'கழிவறை', 'शौचालय']);
  W('sleep', '🛏️', ['Sleep', 'தூக்கம்', 'नींद'], ['sleep', 'தூக்கம்', 'नींद']);
  W('pain', '😣', ['Pain', 'வலி', 'दर्द'], ['pain', 'வலி', 'दर्द']);
  W('tired', '😴', ['Tired', 'சோர்வு', 'थकान'], ['tired', 'சோர்வு', 'थकान']);
  W('happy', '😊', ['Happy', 'மகிழ்ச்சி', 'खुश'], ['happy', 'மகிழ்ச்சி', 'खुश']);
  W('sad', '😢', ['Sad', 'வருத்தம்', 'उदास'], ['sad', 'வருத்தம்', 'उदास']);
  W('hungry', '🍽️', ['Hungry', 'பசி', 'भूख'], ['hungry', 'பசி', 'भूख']);
  W('thirsty', '🥤', ['Thirsty', 'தாகம்', 'प्यास'], ['thirsty', 'தாகம்', 'प्यास']);
  W('yes', '👍', ['Yes', 'ஆம்', 'हाँ'], ['yes', 'ஆம்', 'हाँ']);
  W('no', '👎', ['No', 'இல்லை', 'नहीं'], ['no', 'இல்லை', 'नहीं']);
  W('now', '⚡', ['Now', 'இப்போது', 'अभी'], ['now', 'இப்போது', 'अभी']);
  W('more', '➕', ['More', 'மேலும்', 'और'], ['more', 'மேலும்', 'और']);

  /* ---- Profiles: which cards to show first ---- */
  const profiles = {
    home: ['water', 'food', 'hungry', 'thirsty', 'toilet', 'rest', 'sleep', 'help', 'medicine', 'happy', 'sad', 'tired', 'comfortable', 'uncomfortable', 'contactfamily', 'wanttalk', 'cannotspeak', 'thanks', 'please'],
    hospital: ['notwell', 'doctor', 'headache', 'painx', 'pain', 'medneed', 'ambulance', 'medassist', 'help', 'toilet', 'water', 'repeat', 'notunderstand', 'slowly', 'thanks', 'yes', 'no'],
    school: ['explain', 'question', 'writedown', 'moretime', 'mayigo', 'helpthis', 'repeat', 'notunderstand', 'slowly', 'wait', 'sometime', 'yes', 'no', 'okay', 'please', 'thanks'],
    travel: ['busstop', 'station', 'fare', 'showway', 'stay', 'lost', 'whereeat', 'wheretoilet', 'howmuch', 'water', 'food', 'help', 'slowly', 'please', 'thanks'],
    emergency: ['help', 'ambulance', 'doctor', 'medassist', 'contactfamily', 'cannotspeak', 'pain', 'notwell', 'scared', 'unsafe', 'lost', 'wait']
  };

  /* ---- Sentence suggestions: simple fixed rules, not AI ----
     [needs-all, needs-any, [en, ta, hi]] checked against the words and cards chosen so far. */
  const obj = {
    water: ['water', 'தண்ணீர்', 'पानी'], food: ['food', 'உணவு', 'खाना'], medicine: ['medicine', 'மருந்து', 'दवा'],
    rest: ['rest', 'ஓய்வு', 'आराम'], help: ['help', 'உதவி', 'मदद']
  };
  const WANT = (o) => [`I want ${o[0]}.`, `எனக்கு ${o[1]} வேண்டும்.`, `मुझे ${o[2]} चाहिए।`];
  const NEED = (o) => [`I need ${o[0]}.`, `எனக்கு ${o[1]} தேவை.`, `मुझे ${o[2]} की ज़रूरत है।`];
  const GIVE = (o) => [`Please give me ${o[0]}.`, `தயவுசெய்து எனக்கு ${o[1]} கொடுங்கள்.`, `कृपया मुझे ${o[2]} दीजिए।`];
  const rules = [
    { all: ['home'], any: ['want', 'go', 'need', 'i'], s: ['I want to go home.', 'நான் வீட்டிற்குப் போக வேண்டும்.', 'मुझे घर जाना है।'] },
    { all: ['doctor'], any: ['need', 'want', 'i'], s: ['I need to visit a doctor.', 'நான் மருத்துவரைப் பார்க்க வேண்டும்.', 'मुझे डॉक्टर को दिखाना है।'] },
    { all: ['doctor', 'pain'], s: ['I am in pain. I need a doctor.', 'எனக்கு வலிக்கிறது. எனக்கு மருத்துவர் வேண்டும்.', 'मुझे दर्द हो रहा है। मुझे डॉक्टर चाहिए।'] },
    { all: ['toilet'], any: ['need', 'want', 'go', 'i'], s: ['I need to use the toilet.', 'நான் கழிவறைக்குச் செல்ல வேண்டும்.', 'मुझे शौचालय जाना है।'] },
    { all: ['sleep'], any: ['want', 'need', 'i'], s: ['I want to sleep.', 'நான் தூங்க வேண்டும்.', 'मुझे सोना है।'] },
    { all: ['rest'], any: ['want', 'need', 'i'], s: ['I want to rest.', 'நான் ஓய்வெடுக்க வேண்டும்.', 'मुझे आराम करना है।'] },
    { all: ['help', 'please'], s: ['Please help me.', 'தயவுசெய்து எனக்கு உதவுங்கள்.', 'कृपया मेरी मदद कीजिए।'] },
    { all: ['help'], any: ['need', 'want', 'i'], s: ['I need help.', 'எனக்கு உதவி தேவை.', 'मुझे मदद चाहिए।'] },
    { all: ['help'], s: ['Please help me.', 'தயவுசெய்து எனக்கு உதவுங்கள்.', 'कृपया मेरी मदद कीजिए।'] },
    { all: ['pain'], s: ['I am in pain.', 'எனக்கு வலிக்கிறது.', 'मुझे दर्द हो रहा है।'] },
    { all: ['tired'], s: ['I am feeling tired.', 'எனக்குச் சோர்வாக இருக்கிறது.', 'मुझे थकान हो रही है।'] },
    { all: ['happy'], s: ['I am feeling happy.', 'நான் மகிழ்ச்சியாக இருக்கிறேன்.', 'मैं खुश हूँ।'] },
    { all: ['sad'], s: ['I am feeling sad.', 'எனக்கு வருத்தமாக இருக்கிறது.', 'मुझे उदासी महसूस हो रही है।'] },
    { all: ['hungry'], s: ['I am hungry.', 'எனக்குப் பசிக்கிறது.', 'मुझे भूख लगी है।'] },
    { all: ['thirsty'], s: ['I am thirsty.', 'எனக்குத் தாகமாக இருக்கிறது.', 'मुझे प्यास लगी है।'] },
    { all: ['yes'], s: ['Yes.', 'ஆம்.', 'हाँ।'] },
    { all: ['no'], s: ['No.', 'இல்லை.', 'नहीं।'] }
  ];
  // want / need / please with a thing the person can ask for
  const things = ['water', 'food', 'medicine'];
  things.forEach((x) => {
    rules.push({ all: [x, 'please'], s: GIVE(obj[x]) });
    rules.push({ all: [x, 'want'], s: WANT(obj[x]) });
    rules.push({ all: [x, 'need'], s: NEED(obj[x]) });
    rules.push({ all: [x], none: ['want', 'need', 'please'], s: NEED(obj[x]) });
    rules.push({ all: [x], none: ['want', 'need', 'please'], s: WANT(obj[x]) });
  });
  window.BRIDGE_DATA = { cards, words, profiles, rules, cats: ['needs', 'feelings', 'questions', 'polite', 'medical', 'social', 'school', 'travel'] };
})();
