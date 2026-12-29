// Simple translation service for Burmese support
export class TranslationService {
  private static instance: TranslationService;
  private useFallback = true;
  
  private constructor() {}
  
  static getInstance(): TranslationService {
    if (!TranslationService.instance) {
      TranslationService.instance = new TranslationService();
    }
    return TranslationService.instance;
  }
  
  // Translate English to Burmese
  async translateToBurmese(text: string): Promise<string> {
    try {
      // Try to use Google Translate API
      if (!this.useFallback) {
        const translated = await this.googleTranslate(text, 'en', 'my');
        return translated;
      }
    } catch (error) {
      console.log('Translation failed, using fallback:', error);
    }
    
    // Fallback: Simple keyword-based translation
    return this.simpleTranslate(text);
  }
  
  // Translate Burmese to English
  async translateToEnglish(text: string): Promise<string> {
    try {
      // Try to use Google Translate API
      if (!this.useFallback) {
        const translated = await this.googleTranslate(text, 'my', 'en');
        return translated;
      }
    } catch (error) {
      console.log('Translation failed, using fallback:', error);
    }
    
    // Fallback: For now, assume text might already contain English
    // or we can't translate it properly
    return text;
  }
  
  private async googleTranslate(text: string, from: string, to: string): Promise<string> {
    // This is a placeholder - you might use a proper translation API
    // For now, we'll use a simple fallback
    throw new Error('Google Translate not configured');
  }
  
  private simpleTranslate(text: string): string {
    // Simple keyword translations for cybersecurity terms
    const translations: Record<string, string> = {
      'phishing': 'ဖစ်ရှင်း',
      'password': 'စကားဝှက်',
      'security': 'လုံခြုံရေး',
      'cyber': 'ဆိုက်ဘာ',
      'attack': 'တိုက်ခိုက်မှု',
      'hacker': 'ဟက်ကာ',
      'malware': 'မော်လ်ဝဲ',
      'virus': 'ဗိုင်းရပ်စ်',
      'firewall': 'ဖိုင်ယာဝေါလ်',
      'encryption': 'လျှို့ဝှက် ကုဒ်ပြောင်းခြင်း',
      'authentication': 'ခွင့်ပြုချက် အတည်ပြုခြင်း',
      'vulnerability': 'အားနည်းချက်',
      'threat': 'ခြိမ်းခြောက်မှု',
      'protection': 'ကာကွယ်မှု',
      'data': 'အချက်အလက်',
      'network': 'ကွန်ရက်',
      'internet': 'အင်တာနက်',
      'computer': 'ကွန်ပျူတာ',
      'software': 'ဆော့ဖ်ဝဲ',
      'hardware': 'ဟာ့ဒ်ဝဲ',
      'email': 'အီးမေးလ်',
      'website': 'ဝဘ်ဆိုဒ်',
      'download': 'ဒေါင်းလုဒ်',
      'upload': 'အပ်လုဒ်',
      'backup': 'ဘက်အပ်',
      'update': 'အပ်ဒိတ်',
      'scan': 'စကန်',
      'detect': 'ရှာဖွေရန်',
      'prevent': 'ကာကွယ်ရန်',
      'secure': 'လုံခြုံသော',
      'dangerous': 'အန္တရာယ်ရှိသော',
      'safe': 'ဘေးကင်းသော',
      'risk': 'အန္တရာယ်',
      'warning': 'သတိပေးချက်',
      'advice': 'အကြံပြုချက်',
      'guide': 'လမ်းညွှန်',
      'tutorial': 'သင်ခန်းစာ',
      'learn': 'သင်ယူရန်',
      'teach': 'သင်ကြားရန်',
      'explain': 'ရှင်းပြရန်',
      'understand': 'နားလည်ရန်',
      'important': 'အရေးကြီးသော',
      'basic': 'အခြေခံ',
      'advanced': 'အဆင့်မြင့်',
      'simple': 'ရိုးရှင်းသော',
      'complex': 'ရှုပ်ထွေးသော',
      'strong': 'ခိုင်မာသော',
      'weak': 'အားနည်းသော',
      'change': 'ပြောင်းလဲရန်',
      'create': 'ဖန်တီးရန်',
      'delete': 'ဖျက်ရန်',
      'access': 'ဝင်ရောက်ခွင့်',
      'block': 'ပိတ်ပင်ရန်',
      'allow': 'ခွင့်ပြုရန်',
      'verify': 'စစ်ဆေးရန်',
      'trust': 'ယုံကြည်ရန်',
      'suspect': 'သံသယရှိရန်',
    };
    
    // Simple translation logic
    let translated = text;
    Object.entries(translations).forEach(([english, burmese]) => {
      const regex = new RegExp(`\\b${english}\\b`, 'gi');
      translated = translated.replace(regex, burmese);
    });
    
    return translated;
  }
  
  // Detect if text contains Burmese
  containsBurmese(text: string): boolean {
    const burmeseRegex = /[က-အ]/;
    return burmeseRegex.test(text);
  }
  
  // Detect if text is mostly English
  isMostlyEnglish(text: string): boolean {
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    const totalChars = text.length;
    return englishChars / totalChars > 0.7;
  }
}

export function translateFullResponseToBurmese(englishText: string): string {
  // This is a more comprehensive translation for common cybersecurity responses
  const translationMap = {
    'phishing is a type of cyber attack': 'ဖစ်ရှင်း ဆိုသည်မှာ ဆိုက်ဘာ တိုက်ခိုက်မှု တစ်မျိုးဖြစ်ပါသည်',
    'phishing is like a trick': 'ဖစ်ရှင်း ဆိုသည်မှာ လှည့်စားခြင်း တစ်မျိုးဖြစ်ပါသည်',
    'when someone tries to trick you': 'တစ်စုံတစ်ယောက်က သင့်ကို လှည့်စားရန် ကြိုးစားခြင်း',
    'personal information': 'ကိုယ်ရေးကိုယ်တာ အချက်အလက်များ',
    'password or credit card number': 'စကားဝှက် သို့မဟုတ် ကရက်ဒစ်ကတ်နံပါတ်',
    'fake email or message': 'အတု အီးမေးလ် သို့မဟုတ် မက်ဆေ့ချ်',
    'looks like it\'s from a trustworthy source': 'ယုံကြည်စိတ်ချရသော အရင်းအမြစ်မှ ထွက်လာသည်ဟု ထင်ရသည်',
    'click on a link or open a file': 'လင့်ခ်ကို နှိပ်ခြင်း သို့မဟုတ် ဖိုင်ဖွင့်ခြင်း',
    'steal your information': 'သင့်အချက်အလက်များ ခိုးယူခြင်း',
    'sneaky way to get your data': 'သင့်ဒေတာရရန် လိမ္မာပါးနပ်သော နည်းလမ်း',
    'fake emails': 'အတု အီးမေးလ်များ',
    'fake websites': 'အတု ဝဘ်ဆိုဒ်များ',
    'text messages': 'စာတိုပို့ခြင်း',
    'how to protect yourself': 'ကိုယ့်ကိုယ်ကို ဘယ်လိုကာကွယ်မလဲ',
    'don\'t click on suspicious links': 'သံသယဖြစ်ဖွယ် လင့်ခ်များကို မနှိပ်ပါနှင့်',
    'don\'t open attachments': 'တွဲဖက်ဖိုင်များကို မဖွင့်ပါနှင့်',
    'verify the sender': 'ပို့သူကို စစ်ဆေးပါ',
    'be careful with links': 'လင့်ခ်များနှင့် ပတ်သက်၍ သတိထားပါ',
    'never give out personal information': 'ကိုယ်ရေးကိုယ်တာ အချက်အလက်များကို ဘယ်တော့မှ မပေးပါနှင့်',
    'summary': 'အကျဉ်းချုပ်',
    'common examples': 'သာမန် ဥပမာများ',
    'cybersecurity': 'ဆိုက်ဘာ လုံခြုံရေး',
    'attack': 'တိုက်ခိုက်မှု',
    'protection': 'ကာကွယ်မှု',
    'security': 'လုံခြုံရေး',
    'password': 'စကားဝှက်',
    'email': 'အီးမေးလ်',
    'website': 'ဝဘ်ဆိုဒ်',
    'bank': 'ဘဏ်',
    'company': 'ကုမ္ပဏီ',
    'urgent': 'အရေးတကြီး',
    'legitimate': 'တရားဝင်',
    'trust': 'ယုံကြည်',
    'instincts': 'အလိုအလျောက် ခံစားချက်'
  };
  
  let translated = englishText.toLowerCase();
  
  // Replace common phrases
  Object.entries(translationMap).forEach(([english, burmese]) => {
    const regex = new RegExp(english.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    translated = translated.replace(regex, burmese);
  });
  
  // Capitalize first letter
  if (translated.length > 0) {
    translated = translated.charAt(0).toUpperCase() + translated.slice(1);
  }
  
  return translated;
}

export const translationService = TranslationService.getInstance();