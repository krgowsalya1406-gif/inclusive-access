/* UI translations. Directory entries themselves stay in English; the assistant answers in the chosen language.
   Native-speaker review of hi/ta wording is recommended before launch. */
window.I18N = {
  langs: { en: 'English', hi: 'हिन्दी', ta: 'தமிழ்' },
  speech: { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN' },
  en: {
    skip: 'Skip to main content', nav_find: 'Find help', nav_assistant: 'Ask the assistant', nav_saved: 'Saved', nav_feedback: 'Feedback',
    language: 'Language', voice: 'Voice commands', voice_on: 'Listening - click to stop', login: 'Log in', logout: 'Log out',
    hero_title: 'Breaking barriers, creating equal opportunities.',
    hero_lead: 'One place to find courses, jobs, government schemes and the information you need, in a website that adapts to you.',
    hero_cta: 'Find education, jobs and services', read_page: 'Read this page aloud',
    a11y_title: 'Make this site work for you', a11y_hint: 'Changes apply instantly and are remembered on this device.',
    text_size: 'Text size', size_down: 'Decrease text size', size_up: 'Increase text size',
    contrast: 'High contrast', dyslexia: 'Easy-read font', spacing: 'Wider line spacing', motion: 'Reduce motion',
    read_sel: 'Read selected text', stop_read: 'Stop reading', reset: 'Reset all', reset_done: 'Settings reset',
    hub_title: 'Find help', hub_lead: 'Search the directory or choose a topic. Every entry links to the official source.',
    q_label: 'What are you looking for?', q_ph: 'For example: scholarship, UDID, screen reader',
    tag_label: 'Support needs', any: 'Any', t_visual: 'Vision', t_hearing: 'Hearing', t_mobility: 'Mobility', t_cognitive: 'Learning and thinking', t_speech: 'Speech', t_all: 'Everyone',
    state_label: 'Your state', state_all: 'All states', search: 'Search',
    tab_all: 'All', cat_education: 'Education', cat_employment: 'Employment', cat_services: 'Government services', cat_information: 'Essential information',
    c_education: 'Education', c_employment: 'Employment', c_services: 'Government service', c_information: 'Information',
    results_one: '1 result found.', results_n: '{n} results found.', results_none: 'No results. Try fewer words or choose "All" and "Any".',
    visit: 'Visit website', new_tab: '(opens in a new tab)', save: 'Save', saved_btn: 'Saved', read_aloud: 'Read aloud', share: 'Share', print: 'Print', print_list: 'Print this list',
    provided_by: 'Provided by',
    ai_title: 'Ask the assistant', ai_lead: 'Ask in plain words, for example: "How do I get a disability certificate?" Answers use our directory. Always confirm details with the official office.',
    chat_label: 'Your question', chat_ph: 'Type or use voice commands, then press Send', send: 'Send', thinking: 'Thinking...',
    hello: 'Hello! I can help you find courses, jobs, government schemes and rights information. What do you need today?',
    saved_title: 'Your saved resources', saved_login: 'Log in to save resources and keep your accessibility settings on every device.',
    saved_one: 'You have 1 saved resource.', saved_n: 'You have {n} saved resources.', saved_none: 'Nothing saved yet. Use the Save button on any result.',
    fb_title: 'Tell us what is missing', fb_lead: 'Know a service we should list, or found something hard to use? Let us know.',
    fb_msg: 'Your message', fb_contact: 'Email or phone (optional)', fb_send: 'Send feedback', fb_thanks: 'Thank you. Your message was sent.',
    footer1: 'Inclusive Access - built for Reduced Inequalities. Information is a guide only; confirm eligibility with the official provider.',
    footer2: 'Voice commands (Chrome, Edge): say "go to assistant", "read page", "bigger text", "high contrast" or "stop".',
    auth_login: 'Log in', auth_create: 'Create account', full_name: 'Full name', email: 'Email', password: 'Password (8+ characters)', cancel: 'Cancel',
    switch_new: 'New here? Create an account', switch_have: 'Already have an account? Log in',
    toast_login_save: 'Please log in to save resources.', toast_saved: 'Saved', toast_removed: 'Removed from saved', toast_out: 'You are logged out.',
    toast_welcome: 'Welcome, {name}', toast_select: 'Select some text first, then press this button.', toast_no_tts: 'Reading aloud is not supported in this browser.',
    toast_no_voice: 'Voice commands need Chrome or Edge.', toast_mic: 'Microphone unavailable. Check browser permission.', heard: 'Heard: {t}', not_understood: 'Sorry, I did not understand: {t}',
    share_text: '{title} - {desc}', copied: 'Link copied', offline: 'You are offline. Showing saved results from your last visit.', install: 'Install app',
    err_generic: 'Request failed. Please try again.'
  },
  hi: {
    skip: 'मुख्य सामग्री पर जाएँ', nav_find: 'सहायता खोजें', nav_assistant: 'सहायक से पूछें', nav_saved: 'सहेजे गए', nav_feedback: 'सुझाव',
    language: 'भाषा', voice: 'आवाज़ से आदेश', voice_on: 'सुन रहा है - रोकने के लिए दबाएँ', login: 'लॉग इन', logout: 'लॉग आउट',
    hero_title: 'बाधाएँ तोड़ें, समान अवसर बनाएँ।',
    hero_lead: 'पाठ्यक्रम, नौकरियाँ, सरकारी योजनाएँ और ज़रूरी जानकारी एक ही जगह, एक ऐसी वेबसाइट पर जो आपके अनुसार ढल जाती है।',
    hero_cta: 'शिक्षा, रोज़गार और सेवाएँ खोजें', read_page: 'यह पृष्ठ पढ़कर सुनाएँ',
    a11y_title: 'इस साइट को अपने अनुसार बनाएँ', a11y_hint: 'बदलाव तुरंत लागू होते हैं और इस डिवाइस पर याद रखे जाते हैं।',
    text_size: 'अक्षरों का आकार', size_down: 'अक्षर छोटे करें', size_up: 'अक्षर बड़े करें',
    contrast: 'अधिक कंट्रास्ट', dyslexia: 'आसान पढ़ने वाला फ़ॉन्ट', spacing: 'पंक्तियों के बीच अधिक जगह', motion: 'गति कम करें',
    read_sel: 'चुना हुआ पाठ पढ़ें', stop_read: 'पढ़ना रोकें', reset: 'सब रीसेट करें', reset_done: 'सेटिंग रीसेट हो गई',
    hub_title: 'सहायता खोजें', hub_lead: 'निर्देशिका में खोजें या कोई विषय चुनें। हर प्रविष्टि आधिकारिक स्रोत से जुड़ी है।',
    q_label: 'आप क्या खोज रहे हैं?', q_ph: 'जैसे: छात्रवृत्ति, UDID, स्क्रीन रीडर',
    tag_label: 'सहायता की ज़रूरत', any: 'कोई भी', t_visual: 'दृष्टि', t_hearing: 'श्रवण', t_mobility: 'चलने-फिरने में', t_cognitive: 'सीखने और समझने में', t_speech: 'बोलने में', t_all: 'सभी के लिए',
    state_label: 'आपका राज्य', state_all: 'सभी राज्य', search: 'खोजें',
    tab_all: 'सभी', cat_education: 'शिक्षा', cat_employment: 'रोज़गार', cat_services: 'सरकारी सेवाएँ', cat_information: 'ज़रूरी जानकारी',
    c_education: 'शिक्षा', c_employment: 'रोज़गार', c_services: 'सरकारी सेवा', c_information: 'जानकारी',
    results_one: '1 परिणाम मिला।', results_n: '{n} परिणाम मिले।', results_none: 'कोई परिणाम नहीं। कम शब्द आज़माएँ या "सभी" और "कोई भी" चुनें।',
    visit: 'वेबसाइट देखें', new_tab: '(नए टैब में खुलता है)', save: 'सहेजें', saved_btn: 'सहेजा गया', read_aloud: 'पढ़कर सुनाएँ', share: 'साझा करें', print: 'प्रिंट', print_list: 'यह सूची प्रिंट करें',
    provided_by: 'प्रदाता',
    ai_title: 'सहायक से पूछें', ai_lead: 'सरल शब्दों में पूछें, जैसे: "विकलांगता प्रमाणपत्र कैसे मिलेगा?" उत्तर हमारी निर्देशिका पर आधारित हैं। विवरण हमेशा आधिकारिक कार्यालय से पक्का करें।',
    chat_label: 'आपका प्रश्न', chat_ph: 'लिखें या आवाज़ का उपयोग करें, फिर भेजें दबाएँ', send: 'भेजें', thinking: 'सोच रहा है...',
    hello: 'नमस्ते! मैं पाठ्यक्रम, नौकरियाँ, सरकारी योजनाएँ और अधिकारों की जानकारी खोजने में आपकी मदद कर सकता हूँ। आज आपको क्या चाहिए?',
    saved_title: 'आपके सहेजे गए संसाधन', saved_login: 'संसाधन सहेजने और हर डिवाइस पर अपनी सेटिंग रखने के लिए लॉग इन करें।',
    saved_one: 'आपके पास 1 सहेजा हुआ संसाधन है।', saved_n: 'आपके पास {n} सहेजे हुए संसाधन हैं।', saved_none: 'अभी कुछ सहेजा नहीं है। किसी भी परिणाम पर "सहेजें" बटन दबाएँ।',
    fb_title: 'हमें बताएँ क्या छूट गया है', fb_lead: 'कोई ऐसी सेवा जानते हैं जो हमें जोड़नी चाहिए, या कुछ इस्तेमाल करना कठिन लगा? हमें बताएँ।',
    fb_msg: 'आपका संदेश', fb_contact: 'ईमेल या फ़ोन (वैकल्पिक)', fb_send: 'सुझाव भेजें', fb_thanks: 'धन्यवाद। आपका संदेश भेज दिया गया।',
    footer1: 'Inclusive Access - असमानताओं में कमी के लिए बनाया गया। जानकारी केवल मार्गदर्शन है; पात्रता आधिकारिक प्रदाता से पक्की करें।',
    footer2: 'आवाज़ से आदेश (Chrome, Edge): "go to assistant", "read page", "bigger text", "high contrast" या "stop" बोलें। हिन्दी में बोला गया कोई भी प्रश्न सीधे सहायक को भेजा जाता है।',
    auth_login: 'लॉग इन', auth_create: 'खाता बनाएँ', full_name: 'पूरा नाम', email: 'ईमेल', password: 'पासवर्ड (कम से कम 8 अक्षर)', cancel: 'रद्द करें',
    switch_new: 'नए हैं? खाता बनाएँ', switch_have: 'पहले से खाता है? लॉग इन करें',
    toast_login_save: 'संसाधन सहेजने के लिए कृपया लॉग इन करें।', toast_saved: 'सहेजा गया', toast_removed: 'सहेजे हुए से हटाया गया', toast_out: 'आप लॉग आउट हो गए हैं।',
    toast_welcome: 'स्वागत है, {name}', toast_select: 'पहले कुछ पाठ चुनें, फिर यह बटन दबाएँ।', toast_no_tts: 'इस ब्राउज़र में पढ़कर सुनाना समर्थित नहीं है।',
    toast_no_voice: 'आवाज़ से आदेश के लिए Chrome या Edge चाहिए।', toast_mic: 'माइक्रोफ़ोन उपलब्ध नहीं है। ब्राउज़र की अनुमति जाँचें।', heard: 'सुना: {t}', not_understood: 'क्षमा करें, समझ नहीं आया: {t}',
    share_text: '{title} - {desc}', copied: 'लिंक कॉपी हो गया', offline: 'आप ऑफ़लाइन हैं। पिछली बार के सहेजे परिणाम दिखाए जा रहे हैं।', install: 'ऐप इंस्टॉल करें',
    err_generic: 'अनुरोध विफल रहा। कृपया फिर से प्रयास करें।'
  },
  ta: {
    skip: 'முதன்மை உள்ளடக்கத்திற்குச் செல்', nav_find: 'உதவி தேடு', nav_assistant: 'உதவியாளரிடம் கேள்', nav_saved: 'சேமித்தவை', nav_feedback: 'கருத்து',
    language: 'மொழி', voice: 'குரல் கட்டளைகள்', voice_on: 'கேட்கிறது - நிறுத்த அழுத்தவும்', login: 'உள்நுழை', logout: 'வெளியேறு',
    hero_title: 'தடைகளை உடைப்போம், சம வாய்ப்புகளை உருவாக்குவோம்.',
    hero_lead: 'படிப்புகள், வேலைகள், அரசுத் திட்டங்கள் மற்றும் தேவையான தகவல்கள் அனைத்தும் ஒரே இடத்தில், உங்களுக்கு ஏற்ப மாறும் இணையதளத்தில்.',
    hero_cta: 'கல்வி, வேலை மற்றும் சேவைகளைத் தேடு', read_page: 'இந்தப் பக்கத்தைப் படித்துக் காட்டு',
    a11y_title: 'இந்தத் தளத்தை உங்களுக்கு ஏற்றதாக மாற்றுங்கள்', a11y_hint: 'மாற்றங்கள் உடனே பொருந்தும்; இந்தச் சாதனத்தில் நினைவில் இருக்கும்.',
    text_size: 'எழுத்து அளவு', size_down: 'எழுத்தைச் சிறிதாக்கு', size_up: 'எழுத்தைப் பெரிதாக்கு',
    contrast: 'அதிக மாறுபாடு', dyslexia: 'எளிதாகப் படிக்கும் எழுத்துரு', spacing: 'வரிகளுக்கு இடையே அதிக இடைவெளி', motion: 'இயக்கத்தைக் குறை',
    read_sel: 'தேர்ந்த உரையைப் படி', stop_read: 'படிப்பதை நிறுத்து', reset: 'அனைத்தையும் மீட்டமை', reset_done: 'அமைப்புகள் மீட்டமைக்கப்பட்டன',
    hub_title: 'உதவி தேடு', hub_lead: 'தகவல் பட்டியலில் தேடுங்கள் அல்லது தலைப்பைத் தேர்ந்தெடுங்கள். ஒவ்வொன்றும் அதிகாரப்பூர்வ மூலத்துடன் இணைக்கப்பட்டுள்ளது.',
    q_label: 'எதைத் தேடுகிறீர்கள்?', q_ph: 'எடுத்துக்காட்டு: உதவித்தொகை, UDID, திரை வாசிப்பான்',
    tag_label: 'தேவைப்படும் ஆதரவு', any: 'ஏதேனும்', t_visual: 'பார்வை', t_hearing: 'கேட்டல்', t_mobility: 'நடமாட்டம்', t_cognitive: 'கற்றல் மற்றும் சிந்தனை', t_speech: 'பேச்சு', t_all: 'அனைவருக்கும்',
    state_label: 'உங்கள் மாநிலம்', state_all: 'அனைத்து மாநிலங்கள்', search: 'தேடு',
    tab_all: 'அனைத்தும்', cat_education: 'கல்வி', cat_employment: 'வேலைவாய்ப்பு', cat_services: 'அரசு சேவைகள்', cat_information: 'அவசியத் தகவல்',
    c_education: 'கல்வி', c_employment: 'வேலைவாய்ப்பு', c_services: 'அரசு சேவை', c_information: 'தகவல்',
    results_one: '1 முடிவு கிடைத்தது.', results_n: '{n} முடிவுகள் கிடைத்தன.', results_none: 'முடிவுகள் இல்லை. குறைவான சொற்களை முயலுங்கள் அல்லது "அனைத்தும்", "ஏதேனும்" தேர்ந்தெடுங்கள்.',
    visit: 'இணையதளத்தைப் பார்', new_tab: '(புதிய தாவலில் திறக்கும்)', save: 'சேமி', saved_btn: 'சேமிக்கப்பட்டது', read_aloud: 'படித்துக் காட்டு', share: 'பகிர்', print: 'அச்சிடு', print_list: 'இந்தப் பட்டியலை அச்சிடு',
    provided_by: 'வழங்குபவர்',
    ai_title: 'உதவியாளரிடம் கேள்', ai_lead: 'எளிய சொற்களில் கேளுங்கள், எ.கா: "மாற்றுத்திறனாளி சான்றிதழ் எப்படிப் பெறுவது?" பதில்கள் எங்கள் பட்டியலை அடிப்படையாகக் கொண்டவை. விவரங்களை எப்போதும் அதிகாரப்பூர்வ அலுவலகத்தில் உறுதிசெய்யுங்கள்.',
    chat_label: 'உங்கள் கேள்வி', chat_ph: 'தட்டச்சு செய்யுங்கள் அல்லது குரலைப் பயன்படுத்துங்கள், பிறகு அனுப்பு அழுத்தவும்', send: 'அனுப்பு', thinking: 'யோசிக்கிறது...',
    hello: 'வணக்கம்! படிப்புகள், வேலைகள், அரசுத் திட்டங்கள், உரிமைகள் பற்றிய தகவல்களைக் கண்டறிய நான் உதவுவேன். இன்று உங்களுக்கு என்ன வேண்டும்?',
    saved_title: 'நீங்கள் சேமித்த வளங்கள்', saved_login: 'வளங்களைச் சேமிக்கவும், எல்லாச் சாதனங்களிலும் உங்கள் அமைப்புகளை வைத்திருக்கவும் உள்நுழையுங்கள்.',
    saved_one: 'நீங்கள் 1 வளத்தைச் சேமித்துள்ளீர்கள்.', saved_n: 'நீங்கள் {n} வளங்களைச் சேமித்துள்ளீர்கள்.', saved_none: 'இன்னும் எதுவும் சேமிக்கப்படவில்லை. எந்த முடிவிலும் "சேமி" பொத்தானை அழுத்துங்கள்.',
    fb_title: 'எது விடுபட்டுள்ளது என்று சொல்லுங்கள்', fb_lead: 'நாங்கள் சேர்க்க வேண்டிய சேவை தெரியுமா, அல்லது பயன்படுத்தக் கடினமாக இருந்ததா? எங்களுக்குத் தெரிவியுங்கள்.',
    fb_msg: 'உங்கள் செய்தி', fb_contact: 'மின்னஞ்சல் அல்லது தொலைபேசி (விருப்பம்)', fb_send: 'கருத்தை அனுப்பு', fb_thanks: 'நன்றி. உங்கள் செய்தி அனுப்பப்பட்டது.',
    footer1: 'Inclusive Access - சமத்துவமின்மையைக் குறைக்க உருவாக்கப்பட்டது. தகவல்கள் வழிகாட்டுதல் மட்டுமே; தகுதியை அதிகாரப்பூர்வ வழங்குநரிடம் உறுதிசெய்யுங்கள்.',
    footer2: 'குரல் கட்டளைகள் (Chrome, Edge): "go to assistant", "read page", "bigger text", "high contrast" அல்லது "stop" எனச் சொல்லுங்கள். தமிழில் சொல்லும் எந்தக் கேள்வியும் நேரடியாக உதவியாளருக்கு அனுப்பப்படும்.',
    auth_login: 'உள்நுழை', auth_create: 'கணக்கை உருவாக்கு', full_name: 'முழுப் பெயர்', email: 'மின்னஞ்சல்', password: 'கடவுச்சொல் (குறைந்தது 8 எழுத்துகள்)', cancel: 'ரத்து செய்',
    switch_new: 'புதியவரா? கணக்கை உருவாக்குங்கள்', switch_have: 'ஏற்கெனவே கணக்கு உள்ளதா? உள்நுழையுங்கள்',
    toast_login_save: 'வளங்களைச் சேமிக்க உள்நுழையுங்கள்.', toast_saved: 'சேமிக்கப்பட்டது', toast_removed: 'சேமித்ததிலிருந்து நீக்கப்பட்டது', toast_out: 'நீங்கள் வெளியேறிவிட்டீர்கள்.',
    toast_welcome: 'வரவேற்கிறோம், {name}', toast_select: 'முதலில் சில உரையைத் தேர்ந்தெடுத்து, பிறகு இந்தப் பொத்தானை அழுத்துங்கள்.', toast_no_tts: 'இந்த உலாவியில் படித்துக் காட்டுதல் ஆதரிக்கப்படவில்லை.',
    toast_no_voice: 'குரல் கட்டளைகளுக்கு Chrome அல்லது Edge தேவை.', toast_mic: 'மைக்ரோஃபோன் கிடைக்கவில்லை. உலாவி அனுமதியைச் சரிபாருங்கள்.', heard: 'கேட்டது: {t}', not_understood: 'மன்னிக்கவும், புரியவில்லை: {t}',
    share_text: '{title} - {desc}', copied: 'இணைப்பு நகலெடுக்கப்பட்டது', offline: 'நீங்கள் ஆஃப்லைனில் உள்ளீர்கள். கடைசி வருகையில் சேமித்த முடிவுகள் காட்டப்படுகின்றன.', install: 'செயலியை நிறுவு',
    err_generic: 'கோரிக்கை தோல்வியடைந்தது. மீண்டும் முயலுங்கள்.'
  }
};

Object.assign(I18N.en, {
  new_password: 'New password (8+ characters)', forgot_link: 'Forgot your password?', forgot_title: 'Reset your password', send_link: 'Email me a reset link',
  back_login: 'Back to log in', forgot_sent: 'If that email has an account, a reset link is on its way. It works for 1 hour. Check your spam folder too.',
  reset_title: 'Choose a new password', set_password: 'Save new password', reset_done: 'Your password was changed. Please log in.'
});
Object.assign(I18N.hi, {
  new_password: 'नया पासवर्ड (कम से कम 8 अक्षर)', forgot_link: 'पासवर्ड भूल गए?', forgot_title: 'पासवर्ड रीसेट करें', send_link: 'मुझे रीसेट लिंक ईमेल करें',
  back_login: 'लॉग इन पर वापस जाएँ', forgot_sent: 'अगर इस ईमेल पर खाता है, तो रीसेट लिंक भेजा जा रहा है। यह 1 घंटे तक चलेगा। स्पैम फ़ोल्डर भी देखें।',
  reset_title: 'नया पासवर्ड चुनें', set_password: 'नया पासवर्ड सहेजें', reset_done: 'आपका पासवर्ड बदल गया है। कृपया लॉग इन करें।'
});
Object.assign(I18N.ta, {
  new_password: 'புதிய கடவுச்சொல் (8+ எழுத்துகள்)', forgot_link: 'கடவுச்சொல்லை மறந்துவிட்டீர்களா?', forgot_title: 'கடவுச்சொல்லை மீட்டமை', send_link: 'மீட்டமைப்பு இணைப்பை மின்னஞ்சலில் அனுப்பு',
  back_login: 'உள்நுழைவுக்குத் திரும்பு', forgot_sent: 'இந்த மின்னஞ்சலுக்குக் கணக்கு இருந்தால், மீட்டமைப்பு இணைப்பு அனுப்பப்படும். அது 1 மணி நேரம் செல்லும். ஸ்பேம் கோப்புறையையும் பாருங்கள்.',
  reset_title: 'புதிய கடவுச்சொல்லைத் தேர்வு செய்யுங்கள்', set_password: 'புதிய கடவுச்சொல்லைச் சேமி', reset_done: 'உங்கள் கடவுச்சொல் மாற்றப்பட்டது. உள்நுழையுங்கள்.'
});

/* Voice command status messages. Hindi and Tamil wording was written by an AI and needs native-speaker review. */
Object.assign(I18N.en, {
  voice_starting: 'Starting the microphone...', voice_listening: 'Listening. Say a command, for example "go to settings".', voice_hearing: 'Hearing: {t}',
  voice_off: 'Voice commands are off.', voice_stop_btn: 'Stop', voice_already_in: 'You are already logged in.',
  voice_denied: 'Microphone access is blocked. Allow the microphone for this site in your browser settings (the lock icon next to the address), then try again.',
  voice_nomic: 'No microphone was found. Connect one and try again.'
});
Object.assign(I18N.hi, {
  voice_starting: 'माइक्रोफ़ोन शुरू हो रहा है...', voice_listening: 'सुन रहा है। कोई आदेश बोलें, जैसे "go to settings"।', voice_hearing: 'सुनाई दिया: {t}',
  voice_off: 'आवाज़ से आदेश बंद हैं।', voice_stop_btn: 'रोकें', voice_already_in: 'आप पहले से लॉग इन हैं।',
  voice_denied: 'माइक्रोफ़ोन की अनुमति बंद है। ब्राउज़र सेटिंग में (पते के पास ताले के निशान से) इस साइट के लिए माइक्रोफ़ोन चालू करें और फिर कोशिश करें।',
  voice_nomic: 'कोई माइक्रोफ़ोन नहीं मिला। एक जोड़ें और फिर कोशिश करें।'
});
Object.assign(I18N.ta, {
  voice_starting: 'மைக்ரோஃபோன் தொடங்குகிறது...', voice_listening: 'கேட்கிறது. ஒரு கட்டளையைச் சொல்லுங்கள், எ.கா. "go to settings".', voice_hearing: 'கேட்டது: {t}',
  voice_off: 'குரல் கட்டளைகள் நிறுத்தப்பட்டன.', voice_stop_btn: 'நிறுத்து', voice_already_in: 'நீங்கள் ஏற்கெனவே உள்நுழைந்துள்ளீர்கள்.',
  voice_denied: 'மைக்ரோஃபோன் அனுமதி தடுக்கப்பட்டுள்ளது. உலாவி அமைப்புகளில் (முகவரிக்கு அருகிலுள்ள பூட்டு குறியீடு) இந்தத் தளத்திற்கு அனுமதித்து மீண்டும் முயலுங்கள்.',
  voice_nomic: 'மைக்ரோஃபோன் எதுவும் கிடைக்கவில்லை. ஒன்றை இணைத்து மீண்டும் முயலுங்கள்.'
});
