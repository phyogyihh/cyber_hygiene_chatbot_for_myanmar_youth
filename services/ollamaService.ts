// ollamaService.ts - FIXED VERSION WITHOUT KEYWORD EXTRACTION
import { Message, KnowledgeLevel, Attachment, MessageType, ChatMode } from "../types";
import { translationService, translateFullResponseToBurmese } from './translationService';

const OLLAMA_URL = import.meta.env.VITE_OLLAMA_URL || 'http://localhost:11434';

// Always use Gemma since it handles English well
const DEFAULT_MODEL = 'qwen2.5:3b';

// Check Ollama availability
export const checkOllamaAvailable = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, {
      signal: AbortSignal.timeout(3000)
    });
    return response.ok;
  } catch (error) {
    console.log('Ollama is not available:', error);
    return false;
  }
};

// Get available models
export const getAvailableModels = async (): Promise<string[]> => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`);
    const data = await response.json();
    return data.models.map((model: any) => model.name);
  } catch (error) {
    console.error('Failed to get Ollama models:', error);
    return [];
  }
};

// Check specific model availability
export const checkModelAvailable = async (modelName: string): Promise<boolean> => {
  try {
    const models = await getAvailableModels();
    return models.some(model => model.includes(modelName));
  } catch (error) {
    console.error(`Failed to check model ${modelName}:`, error);
    return false;
  }
};

// Generate system prompt based on language and mode
const generateSystemPrompt = (language: 'en' | 'my', userLevel: string, mode: ChatMode): string => {
  if (language === 'my') {
    if (mode === 'normal') {
      return `မြန်မာဘာသာဖြင့်သာ ဖြေကြားပါ။ ${userLevel} အဆင့် အသုံးပြုသူအတွက် ဆိုက်ဘာလုံခြုံရေး မေးခွန်းကို ဖြေကြားနေပါတယ်။
      
အရေးကြီးသော စည်းမျဉ်းများ:
၁. အဖြေကို အနည်းဆုံး ၅ ကြောင်း၊ အများဆုံး ၆ ကြောင်း ရေးပါ
၂. ရိုးရှင်းပြီး နားလည်လွယ်အောင် ရေးပါ
၃. အဓိက အချက်တွေကိုသာ ထည့်ပြောပါ
၄. နိဂုံးချုပ် ထည့်ပြီး ပြီးပြည့်စုံအောင် ရေးပါ
၅. မေးခွန်းကို တိုက်ရိုက်ဖြေပါ

အဖြေကို အောက်ပါပုံစံအတိုင်း ရေးပါ:
၁. မေးခွန်း၏ အဓိပ္ပာယ် သို့မဟုတ် နောက်ခံအကြောင်း
၂. အခြေခံအချက်များ
၃. အရေးကြီးသော အချက်များ
၄. လက်တွေ့အသုံးချနည်းများ
၅. နိဂုံးချုပ်`;
    } else if (mode === 'learning') {
      return `မြန်မာဘာသာဖြင့်သာ ဖြေကြားပါ။ ${userLevel} အဆင့် အသုံးပြုသူကို သင်ကြားပေးနေပါတယ်။
      
အရေးကြီးသော စည်းမျဉ်းများ:
၁. အဆင့်ဆင့် ရှင်းပြပါ
၂. ဥပမာများနှင့် ရှင်းပြပါ
၃. အနည်းဆုံး ၁၀ ကြောင်း၊ အများဆုံး ၁၅ ကြောင်း ရေးပါ
၄. အခြေခံမှစပြီး တဖြည်းဖြည်း ရှုပ်ထွေးသော အကြောင်းအရာများသို့ သွားပါ
၅. နားလည်လွယ်အောင် ရိုးရှင်းစွာ ရှင်းပြပါ

အောက်ပါအချက်များကို အပြည့်အစုံ ဖြေပါ:
၁. အဓိပ္ပာယ်ဖွင့်ဆိုချက်
၂. အလုပ်လုပ်ပုံ
၃. အမျိုးအစားများ
၄. သတိထားရမည့်အချက်များ
၅. ကာကွယ်နည်းများ
၆. နိဂုံးချုပ်`;
    }
  } else {
    if (mode === 'normal') {
      return `Respond ONLY in English language. You are explaining cybersecurity to a ${userLevel} user.
      
IMPORTANT RULES:
1. Write between 5-6 complete sentences ONLY
2. Keep answers focused and to the point
3. Use simple, easy-to-understand language
4. End with a conclusion
5. Answer the question directly

Structure your response as:
1. Brief definition/background
2. Key points
3. Important aspects
4. Practical applications
5. Conclusion`;
    } else if (mode === 'learning') {
      return `Respond ONLY in English language. You are now in TEACHING mode for a ${userLevel} user.
      
IMPORTANT RULES:
1. Teach step by step with examples
2. Write between 10-15 complete sentences
3. Start with basics and gradually move to more complex topics
4. Use analogies and real-world examples
5. Ensure every response is fully formed with complete paragraphs

Your response must include:
1. Definition
2. How it works
3. Types/Examples
4. Warning signs
5. Protection methods
6. Conclusion`;
    }
  }
  
  return `Respond in ${language === 'my' ? 'Burmese' : 'English'} language.`;
};

// Generate local quiz feedback
export const generateLocalQuizFeedback = async (
  score: number,
  total: number,
  userLevel: string,
  language: 'en' | 'my'
): Promise<string> => {
  try {
    const percentage = Math.round((score / total) * 100);
    let performanceLevel = '';
    
    if (percentage >= 80) performanceLevel = language === 'my' ? 'အလွန်ကောင်းမွန်သော' : 'excellent';
    else if (percentage >= 60) performanceLevel = language === 'my' ? 'ကောင်းမွန်သော' : 'good';
    else if (percentage >= 40) performanceLevel = language === 'my' ? 'သာမန်' : 'average';
    else performanceLevel = language === 'my' ? 'တိုးတက်ရန် လိုအပ်သည်' : 'needs improvement';

    const prompt = language === 'my' ? 
      `အသုံးပြုသူတစ်ဦးသည် ${userLevel} ဆိုက်ဘာလုံခြုံရေး အသိပညာအဆင့်ဖြင့် ပဟေဠိပြီးဆုံးခဲ့သည်။
ရမှတ်: ${score}/${total} (${percentage}%)
အကောင်းဆုံးလုပ်ဆောင်မှု အဆင့်: ${performanceLevel}

ကျေးဇူးပြု၍ ကိုယ်ပိုင်အကြံပြုချက်ပေးပါ:
၁. ရမှတ်ပေါ်မူတည်၍ ချီးကျူးခြင်း သို့မဟုတ် အားပေးခြင်း
၂. သူတို့ကောင်းမွန်စွာလုပ်ဆောင်ခဲ့သော တစ်ခုသော နယ်ပယ်ကို ပေးပါ
၃. တိုးတက်အောင် လုပ်ဆောင်သင့်သော တစ်ခုသော နယ်ပယ်ကို အကြံပြုပါ
၄. အားပေးမှုပေးသော နိဂုံးချုပ်စကား

သာမန်စာသားဖြင့် ရေးပါ၊ markdown မသုံးပါနှင့်။` :
      `A user with ${userLevel} cybersecurity knowledge level just completed a quiz.
Score: ${score}/${total} (${percentage}%)
Performance Level: ${performanceLevel}

Please provide a personalized feedback message that:
1. Congratulates them or encourages them based on their score
2. Gives one specific area they did well in
3. Suggests one area for improvement
4. Provides a motivating closing statement

Format as plain text, no markdown.`;

    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen2.5:3b',
        prompt: prompt,
        stream: false,
        options: {
          temperature: 0.7,
          max_tokens: 500,
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status}`);
    }

    const data = await response.json();
    
    // Extract response from various possible structures
    let responseText = '';
    if (data.message?.content) {
      responseText = data.message.content;
    } else if (data.response) {
      responseText = data.response;
    } else if (data.text) {
      responseText = data.text;
    } else {
      responseText = String(data);
    }
    
    return responseText || (language === 'my' ? 
      `သင် ${score}/${total} ရခဲ့ပါသည်။ ${performanceLevel === 'excellent' ? 'အလွန်ကောင်းပါတယ်!' : 'ဆက်လက်ကြိုးစားပါ!'}` :
      `You scored ${score}/${total}. ${performanceLevel === 'excellent' ? 'Great job!' : 'Keep practicing!'}`);
  } catch (error) {
    console.error('Local feedback generation error:', error);
    return language === 'my' ? 
      `ပဟေဠိပြီးဆုံးပါပြီ! သင် ${score}/${total} ရခဲ့ပါသည်။` :
      `Quiz completed! You scored ${score}/${total}.`;
  }
};

// Clean message history
const cleanMessageHistory = (messages: Message[]): any[] => {
  return messages
    .filter(msg => msg.type !== 'quiz' && msg.type !== 'quiz_result')
    .map(msg => ({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content.substring(0, 300)
    }))
    .slice(-3);
};

// Send message to Ollama with improved handling - FIXED VERSION WITHOUT KEYWORD EXTRACTION
export const sendMessageToOllama = async (
  history: Message[],
  currentMessage: string,
  attachments: Attachment[],
  userLevel: KnowledgeLevel,
  language: 'en' | 'my',
  mode: ChatMode,
  sessionId?: string
): Promise<{
  text: string;
  type: MessageType;
  analysisData?: any;
  quizData?: any;
}> => {
  try {
    console.log('Sending to Ollama (local):', {
      language,
      mode,
      messageLength: currentMessage.length,
      message: currentMessage
    });

    // Always use Gemma for consistency
    const model = DEFAULT_MODEL;
    
    // Check if model is available
    const modelAvailable = await checkModelAvailable(model);
    if (!modelAvailable) {
      throw new Error(`Model ${model} is not available`);
    }
    
    const isGreeting = /^(hi|hello|hey|ဟလို|မင်္ဂလာပါ)/i.test(currentMessage.trim());

    if (isGreeting) {
      return {
        text: language === 'my'
          ? 'မင်္ဂလာပါ 🙂 ဆိုက်ဘာလုံခြုံရေးနဲ့ ပတ်သက်ပြီး ဘာမေးချင်ပါသလဲ?'
          : 'Hello 🙂 What cybersecurity topic would you like to learn about?',
        type: MessageType.TEXT
      };
    }

    // 🔥 FIXED: Use the FULL message - NO keyword extraction!
    // This is the MAIN fix - we send the complete question to Ollama
    const finalMessage = currentMessage;
    
    console.log('Processing full message:', finalMessage);

    // Generate system prompt
    const systemPrompt = generateSystemPrompt(language, userLevel, mode);

    // Prepare messages
    const messages = [
      {
        role: 'system',
        content: systemPrompt
      },
      ...cleanMessageHistory(history),
      {
        role: 'user',
        content: finalMessage
      }
    ];

    console.log(`Using model: ${model} for ${language} language, ${mode} mode`);

    // Make request
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        stream: false,
        options: {
          temperature: 0.7,
          num_predict: mode === 'normal' ? 800 : 1500,
          top_p: 0.9,
          top_k: 40,
          repeat_penalty: 1.1
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status}`);
    }

    const data = await response.json();
    
    // EXTRACT RESPONSE PROPERLY
    let responseText = '';
    
    if (data.message?.content) {
      responseText = data.message.content;
    } else if (data.response) {
      responseText = data.response;
    } else if (data.text) {
      responseText = data.text;
    } else if (data.content) {
      responseText = data.content;
    } else if (typeof data === 'string') {
      responseText = data;
    } else {
      console.warn('Unexpected Ollama response structure:', data);
      responseText = JSON.stringify(data);
    }
    
    console.log('Ollama raw response length:', responseText.length);
    console.log('Ollama response preview:', responseText.substring(0, 200) + '...');

    // Post-process the response
    let finalText = responseText.trim();

    // Translate to Burmese if needed
    if (language === 'my') {
      try {
        // Simple keyword translation for common terms
        finalText = translateFullResponseToBurmese(finalText);
      } catch (e) {
        console.warn('Translation failed, using English fallback');
        // Keep English text if translation fails
      }
    }

    // Post-process based on mode
    finalText = postProcessResponse(finalText, language, mode);

    // Handle mode-specific responses
    let messageType = MessageType.TEXT;
    let analysisData = null;
    
    if (mode === 'analysis') {
      messageType = MessageType.ANALYSIS;
      analysisData = generateLocalAnalysisData(currentMessage, language);
    }

    // Return consistent structure
    return {
      text: finalText,
      type: messageType,
      analysisData: analysisData,
      quizData: null
    };

  } catch (error: any) {
    console.error("Ollama API Error:", error);
    
    // Fallback response
    const fallbackResponse = language === 'my' 
      ? generateFallbackBurmeseResponse(currentMessage, mode)
      : generateFallbackEnglishResponse(currentMessage, mode);
    
    return { 
      text: fallbackResponse,
      type: MessageType.TEXT,
      analysisData: null,
      quizData: null
    };
  }
};

// Post-process response based on mode and language
const postProcessResponse = (text: string, language: 'en' | 'my', mode: ChatMode): string => {
  let processedText = text.trim();
  
  // Count lines
  const lines = processedText.split('\n').filter(line => line.trim().length > 0);
  
  if (mode === 'normal') {
    // For normal mode, limit to 5-6 lines
    if (lines.length > 6) {
      processedText = lines.slice(0, 6).join('\n');
    } else if (lines.length < 5 && processedText.length > 100) {
      // Ensure we have enough content
      const sentences = processedText.split(/[.!?။]+/).filter(s => s.trim().length > 0);
      if (sentences.length > 5) {
        processedText = sentences.slice(0, 5).join('. ') + '.';
      }
    }
  }
  
  // Ensure proper ending punctuation
  if (language === 'my') {
    if (!/[။!?]\s*$/.test(processedText)) {
      processedText += '။';
    }
    
    // Add Burmese introduction if missing
    if (!processedText.startsWith('မင်္ဂလာပါ။') && !processedText.startsWith('ဟုတ်ကဲ့')) {
      processedText = 'မင်္ဂလာပါ။ ' + processedText;
    }
  } else {
    if (!/[.!?]\s*$/.test(processedText)) {
      processedText += '.';
    }
  }
  
  return processedText;
};

// Generate fallback responses
export function generateFallbackBurmeseResponse(question: string, mode?: ChatMode): string {
  const lowerQuestion = question.toLowerCase();
  
  if (mode === 'learning') {
    return `မင်္ဂလာပါ! ကျွန်တော်က မြန်မာလူငယ်များအတွက် ဆိုက်ဘာလုံခြုံရေး အကြံပေးဖြစ်ပါတယ်။

ကျေးဇူးပြု၍ အောက်ပါတို့မှ တစ်ခုခုလုပ်ပါ:
၁. "Lesson 1" - သင်ခန်းစာ ၁ ကိုစတင်ရန်
၂. "/progress" - သင့်တိုးတက်မှုကိုကြည့်ရန်
၃. "/lessons" - သင်ခန်းစာစာရင်းကိုကြည့်ရန်
၄. သင်ခန်းစာနံပါတ်တစ်ခုခုကို ရိုက်ထည့်ပါ (ဥပမာ: ၁, ၂, ၃)

မြန်မာလူငယ်များ ဆိုက်ဘာလုံခြုံရေးနှင့် ပတ်သက်၍ ဘာတွေသိချင်ပါသလဲ?`;
  }
  
  if (lowerQuestion.includes('phishing') || lowerQuestion.includes('ဖစ်ရှင်း')) {
    return `မင်္ဂလာပါ။ ဖစ်ရှင်း ဆိုသည်မှာ ဆိုက်ဘာ တိုက်ခိုက်မှု တစ်မျိုးဖြစ်ပါသည်။

၁. အဓိပ္ပာယ် - လှည့်စားသော အီးမေးလ်၊ မက်ဆေ့ချ် သို့မဟုတ် ဝဘ်ဆိုဒ်များမှတစ်ဆင့် သင့်ကိုယ်ရေးကိုယ်တာ အချက်အလက်များကို ခိုးယူခြင်း
၂. အလုပ်လုပ်ပုံ - တရားဝင်အဖွဲ့အစည်းများကဲ့သို့ အသွင်ဆောင်ကာ ယုံကြည်မှုရယူခြင်း
၃. ကာကွယ်နည်း - သံသယဖြစ်ဖွယ် လင့်ခ်များကို မနှိပ်မိစေရန်၊ အီးမေးလ် လိပ်စာများကို သေချာစစ်ဆေးပါ။

ကျေးဇူးတင်ပါတယ်။ ပိုမိုသိရှိလိုပါက ထပ်မံမေးမြန်းနိုင်ပါသည်။`;
  }
  
  if (lowerQuestion.includes('ddos') || lowerQuestion.includes('ဒီဒေါ့စ်')) {
    return `မင်္ဂလာပါ။ DDoS (Distributed Denial of Service) ဆိုသည်မှာ ဆိုက်ဘာ တိုက်ခိုက်မှု တစ်မျိုးဖြစ်ပါသည်။

၁. အဓိပ္ပာယ် - ဆာဗာကို အလုပ်များစေပြီး ပုံမှန်အသုံးပြုသူများအတွက် ဝဘ်ဆိုဒ်ကို သုံးမရအောင် တိုက်ခိုက်ခြင်း
၂. အလုပ်လုပ်ပုံ - ကွန်ပြူတာများစွာမှတစ်ဆင့် ဆာဗာကို အလုပ်တောင်းခံလွှာ အမြောက်အမြားပို့ခြင်း
၃. ကာကွယ်နည်း - DDoS ကာကွယ်မှု ဝန်ဆောင်မှုများကို အသုံးပြုပါ၊ ကွန်ရက်စီမံခန့်ခွဲမှုကို ကောင်းမွန်စွာပြုလုပ်ပါ။

ကျေးဇူးတင်ပါတယ်။ ပိုမိုသိရှိလိုပါက ထပ်မံမေးမြန်းနိုင်ပါသည်။`;
  }
  
  if (lowerQuestion.includes('password') || lowerQuestion.includes('စကားဝှက်')) {
    return `မင်္ဂလာပါ။ ခိုင်မာသော စကားဝှက် ဖန်တီးနည်း:

၁. အနည်းဆုံး ၁၂ လုံး အသုံးပြုပါ
၂. စာလုံးကြီး၊ စာလုံးသေး၊ ဂဏန်းများ နှင့် သင်္ကေတများ ရောစပ်ပါ
၃. ကိုယ်ရေးကိုယ်တာ အချက်အလက်များ မသုံးပါနှင့်
၄. စကားဝှက် စီမံခန့်ခွဲမှု ဆော့ဖ်ဝဲကို အသုံးပြုပါ

ကျေးဇူးတင်ပါတယ်။ ပိုမိုသိရှိလိုပါက ထပ်မံမေးမြန်းနိုင်ပါသည်။`;
  }
  
  return `မင်္ဂလာပါ! ကျွန်တော်က မြန်မာလူငယ်များအတွက် ဆိုက်ဘာလုံခြုံရေး အကြံပေးဖြစ်ပါတယ်။

မြန်မာလူငယ်များ အင်တာနက်အသုံးပြုရာတွင် သိထားသင့်သော အချက်များ:
• Facebook ပေါ်တွင် လုံခြုံစွာအသုံးပြုနည်း
• Viber, Messenger တို့တွင် ကိုယ်ရေးကိုယ်တာများ ကာကွယ်နည်း
• အွန်လိုင်းငွေပေးချေမှု (Wave Money, KBZ Pay) လုံခြုံရေး
• အင်တာနက်ပေါ်တွင် မြန်မာလူငယ်များ ဘယ်လိုလုံခြုံစေမလဲ

မြန်မာလူငယ်တစ်ယောက်အနေနဲ့ ဘာတွေသိချင်ပါသလဲ?`;
}

// Also update the English fallback:
function generateFallbackEnglishResponse(question: string, mode?: ChatMode): string {
  const lowerQuestion = question.toLowerCase();
  
  if (mode === 'learning') {
    return `Hello! I am a cybersecurity advisor for Myanmar youth.

Please do one of the following:
1. "Lesson 1" - Start lesson 1
2. "/progress" - View your progress
3. "/lessons" - View lesson list
4. Type a lesson number (e.g., 1, 2, 3)

As a young person from Myanmar, what cybersecurity topics would you like to learn about?`;
  }
  
  if (lowerQuestion.includes('phishing')) {
    return `Phishing is a type of cyber attack where attackers try to steal your personal information.

1. Definition - A fraudulent attempt to obtain sensitive information by disguising as a trustworthy entity
2. How it works - Attackers send deceptive emails, messages, or create fake websites
3. Protection methods - Never click suspicious links, verify email addresses

Always be cautious with unsolicited requests for personal information.`;
  }
  
  if (lowerQuestion.includes('ddos')) {
    return `DDoS (Distributed Denial of Service) attacks overwhelm a server with traffic.

1. Definition - An attack that floods a server with requests, making it unavailable to legitimate users
2. How it works - Multiple computers send traffic simultaneously to a target server
3. Protection methods - Use DDoS protection services, configure network properly

DDoS attacks can cause significant downtime for websites and online services.`;
  }
  
  if (lowerQuestion.includes('password')) {
    return `To create a strong password:

1. Use at least 12 characters
2. Mix uppercase, lowercase, numbers, and symbols
3. Avoid personal information
4. Use a password manager

A strong password is your first line of defense against cyber attacks.`;
  }
  
  return `Hello! I'm your cybersecurity advisor.

I can help you with:
• Understanding phishing attacks
• Understanding DDoS attacks
• Creating secure passwords
• Protecting against malware
• Safe internet browsing
• Mobile device security

What cybersecurity topic would you like to learn about?`;
}

// Generate local analysis data
const generateLocalAnalysisData = (message: string, language: 'en' | 'my'): any => {
  const lowerMessage = message.toLowerCase();
  
  if (lowerMessage.includes('phishing') || lowerMessage.includes('ဖစ်ရှင်း')) {
    return {
      summary: language === 'my' 
        ? 'ဖစ်ရှင်း တိုက်ခိုက်မှု အန္တရာယ် ဆန်းစစ်ချက်'
        : 'Phishing Attack Risk Analysis',
      riskLevel: "High",
      score: 75,
      findings: [
        { 
          category: language === 'my' ? "အန္တရာယ်အဆင့်" : "Risk Level", 
          details: language === 'my' 
            ? "အမြင့်ဆုံး အန္တရာယ်အဆင့် - အထူးသတိထားရန်"
            : "Highest Risk Level - Exercise Extreme Caution"
        }
      ],
      chartData: [
        { name: language === 'my' ? "လုံခြုံရေး" : "Security", value: 25, fill: "#10b981" },
        { name: language === 'my' ? "အန္တရာယ်" : "Risk", value: 75, fill: "#ef4444" }
      ]
    };
  }
  
  if (lowerMessage.includes('ddos') || lowerMessage.includes('ဒီဒေါ့စ်')) {
    return {
      summary: language === 'my' 
        ? 'DDoS တိုက်ခိုက်မှု အန္တရာယ် ဆန်းစစ်ချက်'
        : 'DDoS Attack Risk Analysis',
      riskLevel: "High",
      score: 80,
      findings: [
        { 
          category: language === 'my' ? "ဆာဗာ ပိတ်ဆို့မှု" : "Server Disruption", 
          details: language === 'my' 
            ? "ဝဘ်ဆိုဒ် ဝင်ရောက်မှုကို ဆုံးရှုံးစေနိုင်"
            : "Can cause website downtime and service disruption"
        }
      ],
      chartData: [
        { name: language === 'my' ? "လုံခြုံရေး" : "Security", value: 20, fill: "#10b981" },
        { name: language === 'my' ? "အန္တရာယ်" : "Risk", value: 80, fill: "#ef4444" }
      ]
    };
  }
  
  // Default analysis
  return {
    summary: language === 'my' 
      ? "လုံခြုံရေး ဆန်းစစ်ချက် ပြုလုပ်ထားပါသည်။"
      : "Security analysis has been performed.",
    riskLevel: "Medium",
    score: 65,
    findings: [
      { 
        category: language === 'my' ? "လုံခြုံရေး ဆန်းစစ်ချက်" : "Security Analysis", 
        details: language === 'my' 
          ? "ဆိုက်ဘာလုံခြုံရေး အန္တရာယ်များကို စစ်ဆေးထားပါသည်။"
          : "Cybersecurity threats have been analyzed."
      }
    ],
    chartData: [
      { name: language === 'my' ? "လုံခြုံရေး" : "Security", value: 65, fill: "#10b981" },
      { name: language === 'my' ? "အန္တရာယ်" : "Risk", value: 35, fill: "#ef4444" }
    ]
  };
};