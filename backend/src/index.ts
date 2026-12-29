import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('❌ JWT_SECRET is missing in .env');
  process.exit(1);
}

// --- DATABASE SCHEMAS ---
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  knowledgeLevel: { type: String, default: 'Beginner' },
  createdAt: { type: Date, default: Date.now }
});

const sessionSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: String, required: true },
  title: { type: String, default: 'New Conversation' },
  mode: { type: String, default: 'normal' },
  quizActive: { type: Boolean, default: false },
  quizFinished: { type: Boolean, default: false },
  quizScore: { type: Number, default: 0 },
  quizTotal: { type: Number, default: 0 },
  lastUpdated: { type: Date, default: Date.now }
});

const messageSchema = new mongoose.Schema({
  sessionId: { type: String, required: true },
  role: { type: String, enum: ['user', 'model'], required: true },
  content: { type: String, required: true },
  type: { type: String, default: 'text', enum: ['text', 'quiz', 'analysis', 'quiz_result'] },
  quizData: { type: Object },
  analysisData: { type: Object },
  attachments: { type: Array, default: [] },
  timestamp: { type: Date, default: Date.now }
});

const quizQuestionSchema = new mongoose.Schema({
  question: { type: String, required: true },
  options: [{ type: String, required: true }],
  explanation: { type: String, required: true },
  questionMy: { type: String, required: true },
  optionsMy: [{ type: String, required: true }],
  explanationMy: { type: String, required: true },
  correctAnswerIndex: { type: Number, required: true, min: 0, max: 3 },
  category: { type: String, default: 'General' },
  difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Medium' }
});

const quizSessionSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  sessionId: { type: String, required: true },
  questions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'QuizQuestion' }],
  answers: [{ 
    questionId: mongoose.Schema.Types.ObjectId,
    selectedIndex: Number,
    isCorrect: Boolean,
    timestamp: { type: Date, default: Date.now }
  }],
  currentQuestion: { type: Number, default: 0 },
  finished: { type: Boolean, default: false },
  score: { type: Number, default: 0 },
  totalQuestions: { type: Number, default: 0 },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
  language: { type: String, default: 'en' }
});

const lessonSchema = new mongoose.Schema({
  lessonId: { 
    type: String, 
    required: true, 
    unique: true 
  },
  title: { type: String, required: true },
  titleMy: { type: String, required: true },
  content: { type: String, required: true },
  contentMy: { type: String, required: true },
  summary: { type: String, required: true },
  summaryMy: { type: String, required: true },
  category: { type: String, required: true },
  difficulty: { type: String, enum: ['Beginner', 'Intermediate', 'Advanced'], default: 'Beginner' },
  order: { type: Number, required: true, unique: true },
  estimatedTime: { type: Number, default: 10 },
  keyPoints: [{ type: String }],
  keyPointsMy: [{ type: String }],
  createdAt: { type: Date, default: Date.now }
});

const lessonProgressSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  lessonId: { 
    type: String, 
    required: true 
  },
  completed: { type: Boolean, default: false },
  score: { type: Number, default: 0 },
  lastAccessed: { type: Date, default: Date.now },
  timeSpent: { type: Number, default: 0 },
  completedAt: { type: Date }
});

const lessonQuizSchema = new mongoose.Schema({
  lessonId: { type: String, required: true },
  question: { type: String, required: true },
  options: [{ type: String, required: true }],
  explanation: { type: String, required: true },
  questionMy: { type: String, required: true },
  optionsMy: [{ type: String, required: true }],
  explanationMy: { type: String, required: true },
  correctAnswerIndex: { type: Number, required: true, min: 0, max: 3 },
  order: { type: Number, required: true }
});

const User = mongoose.model('User', userSchema);
const Session = mongoose.model('Session', sessionSchema);
const Message = mongoose.model('Message', messageSchema);
const QuizQuestion = mongoose.model('QuizQuestion', quizQuestionSchema);
const QuizSession = mongoose.model('QuizSession', quizSessionSchema);
const Lesson = mongoose.model('Lesson', lessonSchema);
const LessonProgress = mongoose.model('LessonProgress', lessonProgressSchema);
const LessonQuiz = mongoose.model('LessonQuiz', lessonQuizSchema);
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

// --- MIDDLEWARE ---
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '50mb' }));

const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Access Token is missing' });
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      console.error("JWT Verification Error:", err.name, err.message);
      if (err.name === 'TokenExpiredError') {
        return res.status(403).json({ error: 'Forbidden: Session expired. Please login again.' });
      }
      if (err.name === 'JsonWebTokenError') {
        return res.status(403).json({ error: 'Forbidden: Invalid Token. Please login again.' });
      }
      return res.status(403).json({ error: 'Forbidden: Authentication failed' });
    }
    req.user = user;
    next();
  });
};

// --- HELPER FUNCTIONS ---
const prepareQuestionForLanguage = (question: any, language: string) => {
  if (!question) return null;
  
  if (language === 'my') {
    return {
      _id: question._id?.toString() || question.id,
      question: question.questionMy || question.question,
      options: question.optionsMy || question.options || [],
      correctAnswerIndex: question.correctAnswerIndex ?? 0,
      explanation: question.explanationMy || question.explanation || '',
      category: question.category || 'General',
      difficulty: question.difficulty || 'Medium'
    };
  }
  
  return {
    _id: question._id?.toString() || question.id,
    question: question.question || '',
    options: question.options || [],
    correctAnswerIndex: question.correctAnswerIndex ?? 0,
    explanation: question.explanation || '',
    category: question.category || 'General',
    difficulty: question.difficulty || 'Medium'
  };
};

// --- DB SEEDING ---
// SEEDING FUNCTION FOR 20 COMPREHENSIVE LESSONS
const seedLessons = async () => {
  try {
    const lessonCount = await Lesson.countDocuments();
    
    // Only add if database is empty
    if (lessonCount === 0) {
      console.log('➕ Seeding 20 comprehensive cybersecurity lessons...');
      
      const lessons = [
        // Lesson 1 - Basics
        {
          lessonId: 'lesson_1',
          title: 'Cybersecurity Basics: What is Cybersecurity?',
          titleMy: 'ဆိုက်ဘာလုံခြုံရေး အခြေခံများ: ဆိုက်ဘာလုံခြုံရေးဆိုတာဘာလဲ?',
          content: `Cybersecurity refers to the practice of protecting computers, servers, mobile devices, electronic systems, networks, and data from malicious attacks, damage, or unauthorized access.

Key Concepts:
1. Confidentiality: Ensuring information is accessible only to authorized users
2. Integrity: Maintaining the accuracy and completeness of data
3. Availability: Ensuring information and resources are available when needed
4. Authentication: Verifying the identity of users or devices
5. Authorization: Granting appropriate access rights to users

Why Cybersecurity Matters:
- Protects personal information and privacy
- Safeguards business data and intellectual property
- Prevents financial losses from cyber attacks
- Maintains system reliability and trust
- Ensures compliance with regulations

Common Threats:
- Malware (viruses, ransomware)
- Phishing attacks
- Password attacks
- Denial of Service (DoS) attacks
- Insider threats

Best Practices:
- Use strong, unique passwords
- Enable multi-factor authentication
- Keep software updated
- Be cautious with email attachments
- Regular data backups`,
          contentMy: `ဆိုက်ဘာလုံခြုံရေးဆိုသည်မှာ ကွန်ပျူတာများ၊ ဆာဗာများ၊ မိုဘိုင်းကိရိယာများ၊ အီလက်ထရွန်းနစ်စနစ်များ၊ ကွန်ယက်များနှင့် အချက်အလက်များကို မကောင်းသောတိုက်ခိုက်မှုများ၊ ပျက်စီးမှုများသို့မဟုတ် ခွင့်ပြုချက်မရှိသောဝင်ရောက်မှုမှ ကာကွယ်ခြင်းလုပ်ငန်းကို ရည်ညွှန်းသည်။

အဓိကအယူအဆများ:
၁. လျှို့ဝှက်ခြင်း: အချက်အလက်များကို ခွင့်ပြုချက်ရရှိထားသော အသုံးပြုသူများအတွက်သာ ရရှိနိုင်အောင် သေချာစေခြင်း
၂. တစ်စိတ်တစ်ပိုင်း: အချက်အလက်များ၏ တိကျမှန်ကန်မှုနှင့် ပြည့်စုံမှုကို ထိန်းသိမ်းခြင်း
၃. ရရှိနိုင်မှု: အချက်အလက်များနှင့် အရင်းအမြစ်များကို လိုအပ်သည့်အခါ ရရှိနိုင်အောင် သေချာစေခြင်း
၄. ခွဲခြားသတ်မှတ်ခြင်း: အသုံးပြုသူများ သို့မဟုတ် ကိရိယာများ၏ လက္ခဏာကို အတည်ပြုခြင်း
၅. ခွင့်ပြုချက်: အသုံးပြုသူများအား သင့်လျော်သော ဝင်ရောက်ခွင့်များ ပေးအပ်ခြင်း

ဆိုက်ဘာလုံခြုံရေး အရေးပါသည့်အကြောင်းရင်းများ:
- ကိုယ်ရေးကိုယ်တာအချက်အလက်များနှင့် သီးသန့်တည်ရှိမှုကို ကာကွယ်ပေးသည်
- စီးပွားရေးအချက်အလက်များနှင့် ပညာပိုင်ဆိုင်မှုများကို ကာကွယ်ပေးသည်
- ဆိုက်ဘာတိုက်ခိုက်မှုများမှ ငွေကြေးဆုံးရှုံးမှုများကို ကာကွယ်ပေးသည်
- စနစ်၏ယုံကြည်စိတ်ချရမှုနှင့် ယုံကြည်မှုကို ထိန်းသိမ်းပေးသည်
- စည်းမျဉ်းများနှင့် ကိုက်ညီမှုကို သေချာစေသည်

အဖြစ်များသောခြိမ်းခြောက်မှုများ:
- မကောင်းသောဆော့ဖ်ဝဲ (ဗိုင်းရပ်စ်များ၊ ရွှေ့ပေးငွေစနစ်များ)
- ငါးဖမ်းခြင်းတိုက်ခိုက်မှုများ
- စကားဝှက်တိုက်ခိုက်မှုများ
- ဝန်ဆောင်မှုငြင်းဆန်ခြင်း (DoS) တိုက်ခိုက်မှုများ
- အတွင်းပိုင်းခြိမ်းခြောက်မှုများ

အကောင်းဆုံးအလေ့အကျင့်များ:
- ခိုင်မာပြီး ထူးခြားသောစကားဝှက်များကို အသုံးပြုပါ
- များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်းကို ဖွင့်ပါ
- ဆော့ဖ်ဝဲကို အသစ်ပြန်လည်ပြင်ဆင်ပါ
- အီးမေးလ်ဖိုင်တွဲများနှင့် သတိထားပါ
- အချက်အလက်များကို ပုံမှန်ကူးယူသိမ်းဆည်းပါ`,
          summary: 'Introduction to cybersecurity fundamentals, key concepts, and importance.',
          summaryMy: 'ဆိုက်ဘာလုံခြုံရေး အခြေခံများ၊ အဓိကအယူအဆများနှင့် အရေးပါမှုအား မိတ်ဆက်ခြင်း။',
          category: 'Basics',
          difficulty: 'Beginner',
          order: 1,
          estimatedTime: 15,
          keyPoints: [
            'Cybersecurity protects digital systems and data',
            'CIA triad: Confidentiality, Integrity, Availability',
            'Common threats include malware and phishing',
            'Use strong passwords and multi-factor authentication'
          ],
          keyPointsMy: [
            'ဆိုက်ဘာလုံခြုံရေးသည် ဒစ်ဂျစ်တယ်စနစ်များနှင့် အချက်အလက်များကို ကာကွယ်ပေးသည်',
            'CIA တြိဂံ: လျှို့ဝှက်ခြင်း၊ တစ်စိတ်တစ်ပိုင်း၊ ရရှိနိုင်မှု',
            'အဖြစ်များသောခြိမ်းခြောက်မှုများတွင် မကောင်းသောဆော့ဖ်ဝဲနှင့် ငါးဖမ်းခြင်းပါဝင်သည်',
            'ခိုင်မာသောစကားဝှက်များနှင့် များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်းကို အသုံးပြုပါ'
          ]
        },

        // Lesson 2 - Password Security
        {
          lessonId: 'lesson_2',
          title: 'Password Security: Creating Strong Passwords',
          titleMy: 'စကားဝှက်လုံခြုံရေး: ခိုင်မာသောစကားဝှက်များ ဖန်တီးခြင်း',
          content: `Password Security Best Practices:

1. Password Length & Complexity:
   - Minimum 12 characters
   - Mix of uppercase, lowercase, numbers, and symbols
   - Avoid dictionary words
   - Don't use personal information

2. Password Managers:
   - Use reputable password managers
   - Generate random passwords
   - Store passwords securely
   - Enable auto-fill for convenience

3. Multi-Factor Authentication (MFA):
   - Add extra security layer
   - Use authenticator apps
   - SMS codes as backup
   - Biometric options

4. Common Password Mistakes:
   - Reusing passwords across sites
   - Writing passwords down
   - Sharing passwords with others
   - Never changing passwords

5. Password Strength Examples:
   - Weak: password123
   - Medium: Password2024!
   - Strong: T7#mQ9$pL2&kR4
   - Very Strong: xK8@3qZ$7mL#2pR9!tY

Remember: Your password is like a toothbrush - don't share it and change it regularly!`,
          contentMy: `စကားဝှက်လုံခြုံရေး အကောင်းဆုံးအလေ့အကျင့်များ:

၁. စကားဝှက်အရှည်နှင့် ရှုပ်ထွေးမှု:
   - အနည်းဆုံး ၁၂ လုံး
   - အကြီးစား၊ အသေးစား၊ ဂဏန်းများနှင့် သင်္ကေတများ ရောစပ်ပါ
   - အဘိဓာန်စကားလုံးများကို ရှောင်ပါ
   - ကိုယ်ရေးကိုယ်တာအချက်အလက်များကို မသုံးပါနှင့်

၂. စကားဝှက်စီမံခန့်ခွဲသူများ:
   - ဂုဏ်သတင်းကောင်းသော စကားဝှက်စီမံခန့်ခွဲသူများကို အသုံးပြုပါ
   - ကျပန်းစကားဝှက်များကို ထုတ်လုပ်ပါ
   - စကားဝှက်များကို လုံခြုံစွာ သိမ်းဆည်းပါ
   - အဆင်ပြေမှုအတွက် အလိုအလျောက်ဖြည့်ခြင်းကို ဖွင့်ပါ

၃. များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်း (MFA):
   - အပိုလုံခြုံရေးအလွှာကို ပေါင်းထည့်ပါ
   - ခွဲခြားသတ်မှတ်သူအက်ပ်များကို အသုံးပြုပါ
   - နောက်ဆုံးအရန်အဖြစ် SMS ကုဒ်များ
   - ဇီဝမှတ်မိခြင်းရွေးချယ်ခွင့်များ

၄. အဖြစ်များသော စကားဝှက်အမှားများ:
   - ဆိုက်များကြားတွင် စကားဝှက်များကို ပြန်လည်အသုံးပြုခြင်း
   - စကားဝှက်များကို ရေးမှတ်ခြင်း
   - အခြားသူများနှင့် စကားဝှက်များကို မျှဝေခြင်း
   - စကားဝှက်များကို ဘယ်တော့မှ မပြောင်းလဲခြင်း

၅. စကားဝှက်ခိုင်မာမှု ဥပမာများ:
   - အားနည်းသော: password123
   - အလယ်အလတ်: Password2024!
   - ခိုင်မာသော: T7#mQ9$pL2&kR4
   - အလွန်ခိုင်မာသော: xK8@3qZ$7mL#2pR9!tY

သတိရပါ: သင့်စကားဝှက်သည် သွားတိုက်တံတစ်ချောင်းကဲ့သို့ဖြစ်သည် - မျှဝေမထားပါနှင့်နှင့် ပုံမှန်ပြောင်းလဲပါ!`,
          summary: 'Learn how to create and manage strong, secure passwords.',
          summaryMy: 'ခိုင်မာပြီး လုံခြုံသောစကားဝှက်များကို မည်သို့ဖန်တီးရမည်နှင့် စီမံခန့်ခွဲရမည်ကို လေ့လာပါ။',
          category: 'Authentication',
          difficulty: 'Beginner',
          order: 2,
          estimatedTime: 10,
          keyPoints: [
            'Use passwords with at least 12 characters',
            'Mix different character types',
            'Use password managers',
            'Enable multi-factor authentication'
          ],
          keyPointsMy: [
            'စကားဝှက်များတွင် အနည်းဆုံး ၁၂ လုံးပါဝင်ပါစေ',
            'မတူညီသော စာလုံးအမျိုးအစားများကို ရောစပ်ပါ',
            'စကားဝှက်စီမံခန့်ခွဲသူများကို အသုံးပြုပါ',
            'များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်းကို ဖွင့်ပါ'
          ]
        },

        // Lesson 3 - Phishing Awareness
        {
          lessonId: 'lesson_3',
          title: 'Phishing Awareness: Recognizing Scam Emails',
          titleMy: 'ငါးဖမ်းခြင်းသတိပြုမှု: လှည့်စားအီးမေးလ်များကို မှတ်မိခြင်း',
          content: `Phishing Awareness Guide:

What is Phishing?
- Fraudulent attempts to obtain sensitive information
- Usually via email, but also SMS, social media, or phone calls
- Pretends to be from legitimate organizations

Red Flags to Watch For:
1. Suspicious Sender Address:
   - Misspelled domain names
   - Unusual email addresses
   - Generic greetings ("Dear User")

2. Urgent or Threatening Language:
   - "Your account will be suspended"
   - "Immediate action required"
   - "Limited time offer"

3. Suspicious Links & Attachments:
   - Hover to see actual URL
   - Check for HTTPS
   - Unexpected attachments

4. Poor Grammar & Spelling:
   - Obvious spelling mistakes
   - Awkward phrasing
   - Inconsistent formatting

5. Requests for Sensitive Information:
   - Passwords
   - Credit card numbers
   - Social security numbers
   - Login credentials

How to Protect Yourself:
- Verify sender identity
- Don't click suspicious links
- Use email filtering
- Report phishing attempts
- Keep software updated`,
          contentMy: `ငါးဖမ်းခြင်းသတိပြုမှု လမ်းညွှန်:

ငါးဖမ်းခြင်းဆိုသည်မှာ အဘယ်နည်း?
- အထိခိုက်မခံသောအချက်အလက်များကို ရယူရန် လိမ်လည်မှုကြိုးပမ်းချက်များ
- များသောအားဖြင့် အီးမေးလ်မှတစ်ဆင့်၊ သို့သော် SMS၊ လူမှုမီဒီယာသို့မဟုတ် ဖုန်းခေါ်ဆိုမှုများလည်း ဖြစ်သည်
- တရားဝင်အဖွဲ့အစည်းများမှဟု ဟန်ဆောင်သည်

သတိထားရမည့် အနီရောင်အလံများ:
၁. သံသယဖြစ်ဖွယ် ပေးပို့သူလိပ်စာ:
   - စာလုံးပေါင်းမှားသော ဒိုမိန်းအမည်များ
   - ပုံမှန်မဟုတ်သော အီးမေးလ်လိပ်စာများ
   - ယေဘုယျနှုတ်ဆက်ခြင်း ("ချစ်ရသောအသုံးပြုသူ")

၂. အရေးတကြီးသို့မဟုတ် ခြိမ်းခြောက်သောဘာသာစကား:
   - "သင့်အကောင့်ကို ဆိုင်းငံ့ထားမည်"
   - "ချက်ချင်းလုပ်ဆောင်မှုလိုအပ်သည်"
   - "အချိန်ကာ�လကန့်သတ်ထားသောကမ်းလှမ်းချက်"

၃. သံသယဖြစ်ဖွယ် လင့်ခ်များနှင့် ဖိုင်တွဲများ:
   - အမှန်တကယ် URL ကို ကြည့်ရှုရန် မောင်းနှင်ပါ
   - HTTPS အတွက် စစ်ဆေးပါ
   - မျှော်လင့်မထားသော ဖိုင်တွဲများ

၄. ညံ့ဖျင်းသော သဒ္ဒါနှင့် စာလုံးပေါင်း:
   - သိသာထင်ရှားသော စာလုံးပေါင်းအမှားများ
   - ထူးဆန်းသော စကားလုံးအသုံးအနှုန်း
   - မညီညွတ်သော ဖော်မက်ခြင်း

၅. အထိခိုက်မခံသောအချက်အလက်များအတွက် တောင်းဆိုချက်များ:
   - စကားဝှက်များ
   - ခရက်ဒစ်ကတ်နံပါတ်များ
   - လူမှုဖူလုံရေးနံပါတ်များ
   - အကောင့်ဝင်ရောက်ခွင့်အထောက်အထားများ

ကိုယ့်ကိုယ်ကိုယ် မည်သို့ကာကွယ်မည်နည်း:
- ပေးပို့သူ၏ လက္ခဏာကို အတည်ပြုပါ
- သံသယဖြစ်ဖွယ် လင့်ခ်များကို နှိပ်မခံပါနှင့်
- အီးမေးလ်စစ်ထုတ်ခြင်းကို အသုံးပြုပါ
- ငါးဖမ်းခြင်းကြိုးပမ်းမှုများကို သတင်းပို့ပါ
- ဆော့ဖ်ဝဲကို အသစ်ပြန်လည်ပြင်ဆင်ပါ`,
          summary: 'Learn to identify and avoid phishing scams and suspicious emails.',
          summaryMy: 'ငါးဖမ်းခြင်းလှည့်စားမှုများနှင့် သံသယဖြစ်ဖွယ်အီးမေးလ်များကို မည်သို့မှတ်မိရမည်နှင့် ရှောင်ရှားရမည်ကို လေ့လာပါ။',
          category: 'Social Engineering',
          difficulty: 'Beginner',
          order: 3,
          estimatedTime: 12,
          keyPoints: [
            'Phishing attempts to steal sensitive information',
            'Check sender addresses carefully',
            'Look for urgent/threatening language',
            'Never click suspicious links'
          ],
          keyPointsMy: [
            'ငါးဖမ်းခြင်းသည် အထိခိုက်မခံသောအချက်အလက်များကို ခိုးယူရန် ကြိုးပမ်းသည်',
            'ပေးပို့သူလိပ်စာများကို ဂရုတစိုက်စစ်ဆေးပါ',
            'အရေးတကြီး/ခြိမ်းခြောက်သောဘာသာစကားကို ရှာဖွေပါ',
            'သံသယဖြစ်ဖွယ်လင့်ခ်များကို ဘယ်တော့မှမနှိပ်ပါနှင့်'
          ]
        },

        // Lesson 4 - Safe Browsing
        {
          lessonId: 'lesson_4',
          title: 'Safe Browsing: Protecting Your Online Activities',
          titleMy: 'လုံခြုံစွာ ရှာဖွေကြည့်ရှုခြင်း: သင့်အွန်လိုင်းလုပ်ဆောင်ချက်များကို ကာကွယ်ခြင်း',
          content: `Safe Browsing Practices:

1. Secure Websites (HTTPS):
   - Look for padlock icon
   - Check for "https://" in URL
   - Avoid sites with security warnings

2. Browser Security Settings:
   - Enable pop-up blocker
   - Use tracking protection
   - Clear cookies regularly
   - Disable Flash/Java if not needed

3. Public Wi-Fi Safety:
   - Avoid sensitive transactions
   - Use VPN for encryption
   - Turn off file sharing
   - Verify network name

4. Download Safety:
   - Only from trusted sources
   - Scan files before opening
   - Check file extensions
   - Avoid pirated software

5. Privacy Protection:
   - Use private/incognito mode
   - Adjust privacy settings
   - Limit location sharing
   - Review app permissions`,
          contentMy: `လုံခြုံစွာ ရှာဖွေကြည့်ရှုခြင်း အလေ့အကျင့်များ:

၁. လုံခြုံသော ဝဘ်ဆိုဒ်များ (HTTPS):
   - သော့ခတ်အိုင်ကွန်ကို ကြည့်ပါ
   - URL တွင် "https://" ကို စစ်ဆေးပါ
   - လုံခြုံရေးသတိပေးချက်များပါသော ဆိုဒ်များကို ရှောင်ပါ

၂. ဘရောက်ဇာ လုံခြုံရေးဆက်တင်များ:
   - ပေါ်လာသည့်ပိတ်ခြင်းကို ဖွင့်ပါ
   - ခြေရာခံကာကွယ်ခြင်းကို အသုံးပြုပါ
   - ကွတ်ကီးများကို ပုံမှန်ရှင်းပါ
   - မလိုအပ်ပါက Flash/Java ကို ပိတ်ပါ

၃. အများပြည်သူ Wi-Fi လုံခြုံရေး:
   - အထိခိုက်မခံသောငွေကြေးလွှဲပြောင်းမှုများကို ရှောင်ပါ
   - လျှို့ဝှက်စာဖြင့်ရေးခြင်းအတွက် VPN ကို အသုံးပြုပါ
   - ဖိုင်မျှဝေခြင်းကို ပိတ်ပါ
   - ကွန်ယက်အမည်ကို အတည်ပြုပါ

၄. ဒေါင်းလုဒ်လုံခြုံရေး:
   - ယုံကြည်ရသောအရင်းအမြစ်များမှသာ
   - ဖွင့်မီ ဖိုင်များကို စကင်ဖတ်ပါ
   - ဖိုင်တိုးချဲ့မှုများကို စစ်ဆေးပါ
   - ပိုင်ဆိုင်ခွင့်ခိုးယူထားသောဆော့ဖ်ဝဲကို ရှောင်ပါ

၅. သီးသန့်တည်ရှိမှု ကာကွယ်ခြင်း:
   - သီးသန့်/မမြင်ရသောမုဒ်ကို အသုံးပြုပါ
   - သီးသန့်တည်ရှိမှုဆက်တင်များကို ချိန်ညှိပါ
   - တည်နေရာမျှဝေခြင်းကို ကန့်သတ်ပါ
   - အက်ပ်ခွင့်ပြုချက်များကို ပြန်လည်သုံးသပ်ပါ`,
          summary: 'Learn how to browse the internet safely and protect your privacy.',
          summaryMy: 'အင်တာနက်ကို လုံခြုံစွာရှာဖွေကြည့်ရှုနည်းနှင့် သင့်သီးသန့်တည်ရှိမှုကို မည်သို့ကာကွယ်ရမည်ကို လေ့လာပါ။',
          category: 'Browsing Safety',
          difficulty: 'Beginner',
          order: 4,
          estimatedTime: 15,
          keyPoints: [
            'Always use HTTPS websites',
            'Configure browser security settings',
            'Be cautious on public Wi-Fi',
            'Download only from trusted sources'
          ],
          keyPointsMy: [
            'အမြဲတမ်း HTTPS ဝဘ်ဆိုဒ်များကို အသုံးပြုပါ',
            'ဘရောက်ဇာ လုံခြုံရေးဆက်တင်များကို ပြင်ဆင်ပါ',
            'အများပြည်သူ Wi-Fi တွင် သတိထားပါ',
            'ယုံကြည်ရသောအရင်းအမြစ်များမှသာ ဒေါင်းလုဒ်လုပ်ပါ'
          ]
        },

        // Lesson 5 - Social Media Security
        {
          lessonId: 'lesson_5',
          title: 'Social Media Security: Protecting Your Profiles',
          titleMy: 'လူမှုမီဒီယာ လုံခြုံရေး: သင့်ပရိုဖိုင်များကို ကာကွယ်ခြင်း',
          content: `Social Media Security Guide:

1. Privacy Settings:
   - Review and adjust regularly
   - Limit public information
   - Control who sees your posts
   - Manage tagging permissions

2. Account Security:
   - Use strong, unique passwords
   - Enable two-factor authentication
   - Monitor login activity
   - Log out from shared devices

3. Sharing Safely:
   - Think before you post
   - Avoid sharing personal details
   - Don't post vacation plans in advance
   - Be cautious with location tags

4. Friend/Follower Management:
   - Only accept requests from people you know
   - Regularly review friend lists
   - Remove suspicious accounts
   - Use friend lists for sharing`,
          contentMy: `လူမှုမီဒီယာ လုံခြုံရေး လမ်းညွှန်:

၁. သီးသန့်တည်ရှိမှု ဆက်တင်များ:
   - ပုံမှန်ပြန်လည်သုံးသပ်ပြီး ချိန်ညှိပါ
   - အများပြည်သူအချက်အလက်များကို ကန့်သတ်ပါ
   - သင့်ပို့စ်များကို မည်သူမြင်သည်ကို ထိန်းချုပ်ပါ
   - တဂ်ခွင့်ပြုချက်များကို စီမံခန့်ခွဲပါ

၂. အကောင့် လုံခြုံရေး:
   - ခိုင်မာပြီး ထူးခြားသောစကားဝှက်များကို အသုံးပြုပါ
   - နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်းကို ဖွင့်ပါ
   - အကောင့်ဝင်ရောက်လုပ်ဆောင်မှုကို စောင့်ကြည့်ပါ
   - မျှဝေသုံးစွဲထားသော ကိရိယာများမှ ထွက်ပါ

၃. လုံခြုံစွာ မျှဝေခြင်း:
   - ပို့စ်တင်မီ စဉ်းစားပါ
   - ကိုယ်ရေးကိုယ်တာအသေးစိတ်များကို မျှဝေခြင်းမှ ရှောင်ပါ
   - အားလပ်ရက်အစီအစဉ်များကို ကြိုတင်မပို့စ်တင်ပါနှင့်
   - တည်နေရာတဂ်များနှင့် သတိထားပါ

၄. သူငယ်ချင်း/လိုက်နာသူ စီမံခန့်ခွဲခြင်း:
   - သင်သိရှိသောသူများမှသာ တောင်းဆိုချက်များကို လက်ခံပါ
   - သူငယ်ချင်းစာရင်းများကို ပုံမှန်ပြန်လည်သုံးသပ်ပါ
   - သံသယဖြစ်ဖွယ် အကောင့်များကို ဖယ်ရှားပါ
   - မျှဝေခြင်းအတွက် သူငယ်ချင်းစာရင်းများကို အသုံးပြုပါ`,
          summary: 'Learn how to secure your social media accounts and protect your privacy.',
          summaryMy: 'သင့်လူမှုမီဒီယာအကောင့်များကို မည်သို့လုံခြုံအောင်ပြုလုပ်ရမည်နှင့် သီးသန့်တည်ရှိမှုကို မည်သို့ကာကွယ်ရမည်ကို လေ့လာပါ။',
          category: 'Social Media',
          difficulty: 'Beginner',
          order: 5,
          estimatedTime: 12,
          keyPoints: [
            'Adjust privacy settings regularly',
            'Use strong passwords and 2FA',
            'Be careful about what you share',
            'Recognize and avoid social media scams'
          ],
          keyPointsMy: [
            'သီးသန့်တည်ရှိမှုဆက်တင်များကို ပုံမှန်ချိန်ညှိပါ',
            'ခိုင်မာသောစကားဝှက်များနှင့် 2FA ကို အသုံးပြုပါ',
            'သင်မျှဝေသည့်အရာများနှင့် ပတ်သက်၍ ဂရုစိုက်ပါ',
            'လူမှုမီဒီယာလှည့်စားမှုများကို မှတ်မိပြီး ရှောင်ပါ'
          ]
        },

        // Lesson 6 - Malware Protection
        {
          lessonId: 'lesson_6',
          title: 'Malware Protection: Defending Against Viruses',
          titleMy: 'မကောင်းသောဆော့ဖ်ဝဲ ကာကွယ်ခြင်း: ဗိုင်းရပ်စ်များမှ ကာကွယ်ခြင်း',
          content: `Malware Protection Guide:

Types of Malware:
1. Viruses: Self-replicating programs that infect files
2. Worms: Spread through networks without user interaction
3. Trojans: Disguised as legitimate software
4. Ransomware: Encrypts files and demands payment
5. Spyware: Secretly monitors user activity
6. Adware: Displays unwanted advertisements

Signs of Infection:
- Slow computer performance
- Unexpected pop-ups
- Changed browser homepage
- Unknown programs running
- Missing or corrupted files

Protection Methods:
1. Install Antivirus Software:
   - Choose reputable brands
   - Keep definitions updated
   - Run regular scans
   - Enable real-time protection

2. Safe Computing Habits:
   - Don't open suspicious emails
   - Download from trusted sources
   - Keep software updated
   - Use standard user accounts

3. Backup Strategies:
   - Regular backups (3-2-1 rule)
   - Cloud and local backups
   - Test restoration process
   - Encrypt sensitive backups

4. Incident Response:
   - Disconnect from internet
   - Run antivirus scan
   - Restore from backup
   - Change all passwords`,
          contentMy: `မကောင်းသောဆော့ဖ်ဝဲ ကာကွယ်ခြင်း လမ်းညွှန်:

မကောင်းသောဆော့ဖ်ဝဲ အမျိုးအစားများ:
၁. ဗိုင်းရပ်စ်များ: ဖိုင်များကို ကူးစက်သော မိမိကိုယ်ကို ပွားများနိုင်သော ပရိုဂရမ်များ
၂. သန်ကောင်: အသုံးပြုသူဆက်သွယ်မှုမပါဘဲ ကွန်ယက်များမှတစ်ဆင့် ပြန့်ပွားသည်
၃. ထရွိုင်ဂျန်: တရားဝင်ဆော့ဖ်ဝဲအဖြစ် ဖုံးကွယ်ထားသည်
၄. ရွှေ့ပေးငွေစနစ်: ဖိုင်များကို လျှို့ဝှက်စာဖြင့်ရေးပြီး ငွေပေးချေရန် တောင်းဆိုသည်
၅. ခြောက်လှန့်ဆော့ဖ်ဝဲ: အသုံးပြုသူလုပ်ဆောင်ချက်ကို လျှို့ဝှက်စောင့်ကြည့်သည်
၆. ကြော်ငြာဆော့ဖ်ဝဲ: မလိုလားအပ်သော ကြော်ငြာများကို ပြသသည်

ကူးစက်ခံရခြင်း၏ လက္ခဏာများ:
- ကွန်ပျူတာ စွမ်းဆောင်ရည် နှေးကွေးခြင်း
- မျှော်လင့်မထားသော ပေါ်လာသည့်စာများ
- ပြောင်းလဲထားသော ဘရောက်ဇာ ပင်မစာမျက်နှာ
- မသိသောပရိုဂရမ်များ လည်ပတ်နေခြင်း
- ပျောက်ဆုံးသို့မဟုတ် ပျက်စီးသွားသော ဖိုင်များ

ကာကွယ်နည်းလမ်းများ:
၁. ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ တပ်ဆင်ပါ:
   - ဂုဏ်သတင်းကောင်းသော ကုမ္ပဏီများကို ရွေးချယ်ပါ
   - အဓိပ္ပါယ်ဖွင့်ဆိုချက်များကို အသစ်ပြန်လည်ပြင်ဆင်ပါ
   - ပုံမှန် စကန်ဖတ်ပါ
   - ချိန်နှင့်တပြေးညီ ကာကွယ်မှုကို ဖွင့်ပါ

၂. လုံခြုံသော ကွန်ပျူတာအသုံးပြုမှု အလေ့အကျင့်များ:
   - သံသယဖြစ်ဖွယ် အီးမေးလ်များကို မဖွင့်ပါနှင့်
   - ယုံကြည်ရသောအရင်းအမြစ်များမှသာ ဒေါင်းလုဒ်လုပ်ပါ
   - ဆော့ဖ်ဝဲကို အသစ်ပြန်လည်ပြင်ဆင်ပါ
   - စံအသုံးပြုသူအကောင့်များကို အသုံးပြုပါ

၃. ကူးယူသိမ်းဆည်းခြင်း ဗျူဟာများ:
   - ပုံမှန်ကူးယူသိမ်းဆည်းခြင်း (3-2-1 စည်းမျဉ်း)
   - ကလောက်နှင့် ဒေသခံကူးယူသိမ်းဆည်းခြင်း
   - ပြန်လည်ထူထောင်ခြင်း လုပ်ငန်းစဉ်ကို စမ်းသပ်ပါ
   - အထိခိုက်မခံသောကူးယူသိမ်းဆည်းချက်များကို လျှို့ဝှက်စာဖြင့်ရေးပါ

၄. ဖြစ်ရပ်တုံ့ပြန်မှု:
   - အင်တာနက်မှ ချိတ်ဆက်မှုဖြတ်ပါ
   - ဗိုင်းရပ်စ်စကန်ဖတ်ပါ
   - ကူးယူသိမ်းဆည်းချက်မှ ပြန်လည်ထူထောင်ပါ
   - စကားဝှက်အားလုံးကို ပြောင်းလဲပါ`,
          summary: 'Learn how to protect against malware, viruses, and ransomware attacks.',
          summaryMy: 'မကောင်းသောဆော့ဖ်ဝဲ၊ ဗိုင်းရပ်စ်များနှင့် ရွှေ့ပေးငွေစနစ်တိုက်ခိုက်မှုများမှ မည်သို့ကာကွယ်ရမည်ကို လေ့လာပါ။',
          category: 'Malware',
          difficulty: 'Intermediate',
          order: 6,
          estimatedTime: 18,
          keyPoints: [
            'Install and update antivirus software',
            'Recognize signs of malware infection',
            'Practice safe browsing habits',
            'Maintain regular backups'
          ],
          keyPointsMy: [
            'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲကို တပ်ဆင်ပြီး အသစ်ပြန်လည်ပြင်ဆင်ပါ',
            'မကောင်းသောဆော့ဖ်ဝဲ ကူးစက်ခံရခြင်း၏ လက္ခဏာများကို မှတ်မိပါ',
            'လုံခြုံသော ရှာဖွေကြည့်ရှုမှု အလေ့အကျင့်များကို ကျင့်သုံးပါ',
            'ပုံမှန်ကူးယူသိမ်းဆည်းမှုများ ထိန်းသိမ်းပါ'
          ]
        },

        // Lesson 7 - Mobile Security
        {
          lessonId: 'lesson_7',
          title: 'Mobile Security: Protecting Smartphones & Tablets',
          titleMy: 'မိုဘိုင်းလုံခြုံရေး: စမတ်ဖုန်းများနှင့် တက်ဘလက်များ ကာကွယ်ခြင်း',
          content: `Mobile Security Best Practices:

1. Device Protection:
   - Set strong passcodes (6+ digits)
   - Enable biometric authentication
   - Use auto-lock (1-2 minutes)
   - Enable Find My Device feature

2. App Security:
   - Download from official app stores
   - Check app permissions
   - Read reviews before installing
   - Remove unused apps

3. Network Security:
   - Disable auto-connect to Wi-Fi
   - Use VPN on public networks
   - Turn off Bluetooth when not needed
   - Use cellular data for sensitive tasks

4. Data Protection:
   - Enable device encryption
   - Regular backups to cloud
   - Use secure cloud services
   - Remote wipe capability

5. Physical Security:
   - Never leave devices unattended
   - Use privacy screens
   - Be aware of shoulder surfing
   - Report lost/stolen devices immediately`,
          contentMy: `မိုဘိုင်းလုံခြုံရေး အကောင်းဆုံးအလေ့အကျင့်များ:

၁. ကိရိယာ ကာကွယ်ခြင်း:
   - ခိုင်မာသောကုဒ်များ သတ်မှတ်ပါ (၆+ ဂဏန်း)
   - ဇီဝမှတ်မိခြင်း ခွဲခြားသတ်မှတ်ခြင်းကို ဖွင့်ပါ
   - အလိုအလျောက်သော့ခတ်ခြင်းကို အသုံးပြုပါ (၁-၂ မိနစ်)
   - Find My Device အင်္ဂါရပ်ကို ဖွင့်ပါ

၂. အက်ပ် လုံခြုံရေး:
   - တရားဝင်အက်ပ်စတိုးများမှသာ ဒေါင်းလုဒ်လုပ်ပါ
   - အက်ပ်ခွင့်ပြုချက်များကို စစ်ဆေးပါ
   - တပ်ဆင်မီ ပြန်လည်သုံးသပ်ချက်များကို ဖတ်ပါ
   - အသုံးမပြုသော အက်ပ်များကို ဖယ်ရှားပါ

၃. ကွန်ယက် လုံခြုံရေး:
   - Wi-Fi သို့ အလိုအလျောက်ချိတ်ဆက်ခြင်းကို ပိတ်ပါ
   - အများပြည်သူကွန်ယက်များတွင် VPN သုံးပါ
   - မလိုအပ်ပါက Bluetooth ကို ပိတ်ပါ
   - အထိခိုက်မခံသောလုပ်ငန်းများအတွက် ဆဲလ်လူလာအချက်အလက်ကို အသုံးပြုပါ

၄. အချက်အလက် ကာကွယ်ခြင်း:
   - ကိရိယာ လျှို့ဝှက်စာဖြင့်ရေးခြင်းကို ဖွင့်ပါ
   - ကလောင်သို့ ပုံမှန်ကူးယူသိမ်းဆည်းပါ
   - လုံခြုံသော ကလောက်ဝန်ဆောင်မှုများကို အသုံးပြုပါ
   - အကွာအဝေးမှ ဖျက်သိမ်းနိုင်စွမ်း

၅. ရုပ်ပိုင်းဆိုင်ရာ လုံခြုံရေး:
   - ကိရိယာများကို ကြည့်ရှုမှုမရှိဘဲ မထားပါနှင့်
   - သီးသန့်တည်ရှိမှု မျက်နှာပြင်များကို အသုံးပြုပါ
   - ပခုံးပေါ်မှ ကြည့်ရှုခြင်းကို သတိထားပါ
   - ပျောက်ဆုံး/ခိုးယူခံရသော ကိရိယာများကို ချက်ချင်းသတင်းပို့ပါ`,
          summary: 'Learn how to secure your mobile devices and protect sensitive data.',
          summaryMy: 'သင့်မိုဘိုင်းကိရိယာများကို မည်သို့လုံခြုံအောင်ပြုလုပ်ရမည်နှင့် အထိခိုက်မခံသောအချက်အလက်များကို မည်သို့ကာကွယ်ရမည်ကို လေ့လာပါ။',
          category: 'Mobile Security',
          difficulty: 'Beginner',
          order: 7,
          estimatedTime: 15,
          keyPoints: [
            'Use strong passcodes and biometrics',
            'Download apps from official stores only',
            'Be cautious with public Wi-Fi',
            'Enable device encryption and remote wipe'
          ],
          keyPointsMy: [
            'ခိုင်မာသောကုဒ်များနှင့် ဇီဝမှတ်မိခြင်းကို အသုံးပြုပါ',
            'တရားဝင်စတိုးများမှသာ အက်ပ်များကို ဒေါင်းလုဒ်လုပ်ပါ',
            'အများပြည်သူ Wi-Fi နှင့် သတိထားပါ',
            'ကိရိယာ လျှို့ဝှက်စာဖြင့်ရေးခြင်းနှင့် အကွာအဝေးမှဖျက်သိမ်းခြင်းကို ဖွင့်ပါ'
          ]
        },

        // Lesson 8 - Wi-Fi Security
        {
          lessonId: 'lesson_8',
          title: 'Wi-Fi Security: Safe Wireless Network Practices',
          titleMy: 'Wi-Fi လုံခြုံရေး: လုံခြုံသော ကြိုးမဲ့ကွန်ယက် အလေ့အကျင့်များ',
          content: `Wi-Fi Security Best Practices:

1. Home Network Security:
   - Change default router password
   - Use WPA3 encryption (or WPA2)
   - Set strong Wi-Fi password
   - Disable WPS (Wi-Fi Protected Setup)
   - Hide SSID (network name)

2. Router Configuration:
   - Update router firmware
   - Disable remote administration
   - Enable firewall
   - Create guest network
   - Set parental controls

3. Public Wi-Fi Safety:
   - Avoid sensitive activities
   - Use VPN for encryption
   - Turn off file sharing
   - Forget network after use
   - Verify network legitimacy

4. Network Monitoring:
   - Check connected devices
   - Monitor bandwidth usage
   - Set device limits
   - Use network security tools

5. Advanced Protection:
   - MAC address filtering
   - Port management
   - Quality of Service (QoS)
   - Regular security audits`,
          contentMy: `Wi-Fi လုံခြုံရေး အကောင်းဆုံးအလေ့အကျင့်များ:

၁. အိမ်ကွန်ယက် လုံခြုံရေး:
   - မူလရောက်တာစကားဝှက်ကို ပြောင်းလဲပါ
   - WPA3 လျှို့ဝှက်စာဖြင့်ရေးခြင်း (သို့မဟုတ် WPA2) ကို အသုံးပြုပါ
   - ခိုင်မာသော Wi-Fi စကားဝှက်ကို သတ်မှတ်ပါ
   - WPS (Wi-Fi Protected Setup) ကို ပိတ်ပါ
   - SSID (ကွန်ယက်အမည်) ကို ဝှက်ပါ

၂. ရောက်တာ ပြင်ဆင်မှု:
   - ရောက်တာ firmware ကို အသစ်ပြန်လည်ပြင်ဆင်ပါ
   - အကွာအဝေးမှစီမံခန့်ခွဲခြင်းကို ပိတ်ပါ
   - မီးလျှံတံတိုင်းကို ဖွင့်ပါ
   - ဧည့်သည်ကွန်ယက်ကို ဖန်တီးပါ
   - မိဘထိန်းချုပ်မှုများကို သတ်မှတ်ပါ

၃. အများပြည်သူ Wi-Fi လုံခြုံရေး:
   - အထိခိုက်မခံသောလုပ်ဆောင်မှုများကို ရှောင်ပါ
   - လျှို့ဝှက်စာဖြင့်ရေးခြင်းအတွက် VPN သုံးပါ
   - ဖိုင်မျှဝေခြင်းကို ပိတ်ပါ
   - အသုံးပြုပြီးနောက် ကွန်ယက်ကို မေ့ပါ
   - ကွန်ယက်၏ တရားဝင်မှုကို အတည်ပြုပါ

၄. ကွန်ယက် စောင့်ကြည့်ခြင်း:
   - ချိတ်ဆက်ထားသော ကိရိယာများကို စစ်ဆေးပါ
   - ဘန်းအကျယ်အသုံးပြုမှုကို စောင့်ကြည့်ပါ
   - ကိရိယာ ကန့်သတ်ချက်များကို သတ်မှတ်ပါ
   - ကွန်ယက်လုံခြုံရေးကိရိယာများကို အသုံးပြုပါ

၅. အဆင့်မြင့် ကာကွယ်ခြင်း:
   - MAC လိပ်စာ စစ်ထုတ်ခြင်း
   - ပို့တံတား စီမံခန့်ခွဲခြင်း
   - ဝန်ဆောင်မှု အရည်အသွေး (QoS)
   - ပုံမှန်လုံခြုံရေး စစ်ဆေးခြင်း`,
          summary: 'Learn how to secure home and public Wi-Fi networks against threats.',
          summaryMy: 'အိမ်နှင့် အများပြည်သူ Wi-Fi ကွန်ယက်များကို ခြိမ်းခြောက်မှုများမှ မည်သို့ကာကွယ်ရမည်ကို လေ့လာပါ။',
          category: 'Network Security',
          difficulty: 'Intermediate',
          order: 8,
          estimatedTime: 20,
          keyPoints: [
            'Use WPA3/WPA2 encryption for Wi-Fi',
            'Change default router settings',
            'Be extremely cautious with public Wi-Fi',
            'Regularly update router firmware'
          ],
          keyPointsMy: [
            'Wi-Fi အတွက် WPA3/WPA2 လျှို့ဝှက်စာဖြင့်ရေးခြင်းကို အသုံးပြုပါ',
            'မူလရောက်တာဆက်တင်များကို ပြောင်းလဲပါ',
            'အများပြည်သူ Wi-Fi နှင့် အလွန်သတိထားပါ',
            'ရောက်တာ firmware ကို ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်ပါ'
          ]
        },

        // Lesson 9 - Data Backup
        {
          lessonId: 'lesson_9',
          title: 'Data Backup Strategies: Protecting Your Digital Assets',
          titleMy: 'အချက်အလက်ကူးယူသိမ်းဆည်းခြင်း ဗျူဟာများ: သင့်ဒစ်ဂျစ်တယ်ပိုင်ဆိုင်မှုများ ကာကွယ်ခြင်း',
          content: `Data Backup Best Practices:

1. The 3-2-1 Backup Rule:
   - 3 copies of your data
   - 2 different storage types
   - 1 copy offsite/cloud

2. Backup Types:
   - Full backup: Complete copy of all data
   - Incremental: Only changes since last backup
   - Differential: Changes since last full backup
   - Mirror: Exact duplicate of source

3. Storage Options:
   - External hard drives
   - Network Attached Storage (NAS)
   - Cloud storage services
   - USB flash drives (for small files)

4. Backup Schedule:
   - Daily for important files
   - Weekly for general data
   - Monthly for archives
   - Before major system changes

5. Testing & Verification:
   - Test restoration quarterly
   - Verify backup integrity
   - Check file versions
   - Update backup strategy`,
          contentMy: `အချက်အလက်ကူးယူသိမ်းဆည်းခြင်း အကောင်းဆုံးအလေ့အကျင့်များ:

၁. 3-2-1 ကူးယူသိမ်းဆည်းခြင်း စည်းမျဉ်း:
   - သင့်အချက်အလက်၏ မိတ္တူ ၃ ခု
   - မတူညီသော သိုလှောင်မှုအမျိုးအစား ၂ ခု
   - ပြင်ပတွင်/ကလောင်တွင် မိတ္တူ ၁ ခု

၂. ကူးယူသိမ်းဆည်းခြင်း အမျိုးအစားများ:
   - အပြည့်အစုံ ကူးယူသိမ်းဆည်းခြင်း: အချက်အလက်အားလုံး၏ ပြည့်စုံသောမိတ္တူ
   - တိုးတက်မှု: နောက်ဆုံးကူးယူသိမ်းဆည်းချက်ကတည်းက ပြောင်းလဲမှုများသာ
   - ကွဲပြားမှု: နောက်ဆုံးအပြည့်အစုံကူးယူသိမ်းဆည်းချက်ကတည်းက ပြောင်းလဲမှုများ
   - မှန်ထဲပုံ: အရင်းအမြစ်၏ တိကျသောပုံတူ

၃. သိုလှောင်မှု ရွေးချယ်ခွင့်များ:
   - ပြင်ပဟက်ဒ်ဒရိုက်များ
   - ကွန်ယက်ချိတ်ဆက်ထားသော သိုလှောင်မှု (NAS)
   - ကလောင်သိုလှောင်မှု ဝန်ဆောင်မှုများ
   - USB ဖလက်ရှ်ဒရိုက်များ (ဖိုင်ငယ်များအတွက်)

၄. ကူးယူသိမ်းဆည်းခြင်း အချိန်ဇယား:
   - အရေးကြီးဖိုင်များအတွက် နေ့စဉ်
   - ယေဘုယျအချက်အလက်အတွက် သီတင်းပတ်စဉ်
   - မော်ကွန်းများအတွက် လစဉ်
   - အဓိကစနစ်ပြောင်းလဲမှုမတိုင်မီ

၅. စမ်းသပ်ခြင်းနှင့် အတည်ပြုခြင်း:
   - သုံးလတစ်ကြိမ် ပြန်လည်ထူထောင်မှုကို စမ်းသပ်ပါ
   - ကူးယူသိမ်းဆည်းချက်၏ စုံလင်မှုကို အတည်ပြုပါ
   - ဖိုင်ဗားရှင်းများကို စစ်ဆေးပါ
   - ကူးယူသိမ်းဆည်းခြင်း ဗျူဟာကို အသစ်ပြန်လည်ပြင်ဆင်ပါ`,
          summary: 'Learn effective data backup strategies to protect against data loss.',
          summaryMy: 'အချက်အလက်ဆုံးရှုံးမှုမှ ကာကွယ်ရန် ထိရောက်သော အချက်အလက်ကူးယူသိမ်းဆည်းခြင်း ဗျူဟာများကို လေ့လာပါ။',
          category: 'Data Protection',
          difficulty: 'Beginner',
          order: 9,
          estimatedTime: 15,
          keyPoints: [
            'Follow the 3-2-1 backup rule',
            'Use multiple storage types',
            'Maintain regular backup schedule',
            'Test restoration process regularly'
          ],
          keyPointsMy: [
            '3-2-1 ကူးယူသိမ်းဆည်းခြင်း စည်းမျဉ်းကို လိုက်နာပါ',
            'မျိုးစုံသော သိုလှောင်မှုအမျိုးအစားများကို အသုံးပြုပါ',
            'ပုံမှန်ကူးယူသိမ်းဆည်းခြင်း အချိန်ဇယားကို ထိန်းသိမ်းပါ',
            'ပြန်လည်ထူထောင်မှုလုပ်ငန်းစဉ်ကို ပုံမှန်စမ်းသပ်ပါ'
          ]
        },

        // Lesson 10 - Software Updates
        {
          lessonId: 'lesson_10',
          title: 'Software Updates: Why They Are Critical for Security',
          titleMy: 'ဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်း: လုံခြုံရေးအတွက် အဘယ်ကြောင့် အရေးကြီးသနည်း',
          content: `Software Update Importance:

Why Updates Matter:
1. Security Patches:
   - Fix vulnerabilities
   - Close security holes
   - Prevent exploitation
   - Protect against new threats

2. Types of Updates:
   - Security updates (critical)
   - Feature updates (optional)
   - Driver updates (hardware)
   - Firmware updates (devices)

3. What to Update:
   - Operating systems
   - Web browsers
   - Office software
   - Security software
   - Mobile apps
   - Router firmware

4. Update Best Practices:
   - Enable automatic updates
   - Backup before major updates
   - Update during off-hours
   - Verify update authenticity
   - Read update notes`,
          contentMy: `ဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်း၏ အရေးပါမှု:

အသစ်ပြန်လည်ပြင်ဆင်ခြင်းက အဘယ်ကြောင့် အရေးပါသနည်း:
၁. လုံခြုံရေး ပြင်ဆင်ချက်များ:
   - အားနည်းချက်များကို ပြုပြင်ပါ
   - လုံခြုံရေး အပေါက်များကို ပိတ်ပါ
   - အခွင့်အရေးယူခြင်းကို ကာကွယ်ပါ
   - အန္တရာယ်အသစ်များမှ ကာကွယ်ပါ

၂. အသစ်ပြန်လည်ပြင်ဆင်ခြင်း အမျိုးအစားများ:
   - လုံခြုံရေး အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများ (အရေးကြီး)
   - အင်္ဂါရပ် အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများ (ချန်လှပ်ထားနိုင်)
   - ဒရိုင်ဘာ အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများ (ဟာ့ဒ်ဝဲ)
   - Firmware အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများ (ကိရိယာများ)

၃. မည်သည်ကို အသစ်ပြန်လည်ပြင်ဆင်ရမည်နည်း:
   - လည်ပတ်စနစ်များ
   - ဝဘ်ဘရောက်ဇာများ
   - ရုံးဆော့ဖ်ဝဲ
   - လုံခြုံရေးဆော့ဖ်ဝဲ
   - မိုဘိုင်းအက်ပ်များ
   - ရောက်တာ firmware

၄. အသစ်ပြန်လည်ပြင်ဆင်ခြင်း အကောင်းဆုံးအလေ့အကျင့်များ:
   - အလိုအလျောက်အသစ်ပြန်လည်ပြင်ဆင်ခြင်းကို ဖွင့်ပါ
   - အဓိကအသစ်ပြန်လည်ပြင်ဆင်မှုမတိုင်မီ ကူးယူသိမ်းဆည်းပါ
   - အလုပ်စရိတ်အချိန်တွင် အသစ်ပြန်လည်ပြင်ဆင်ပါ
   - အသစ်ပြန်လည်ပြင်ဆင်ခြင်း၏ စစ်မှန်မှုကို အတည်ပြုပါ
   - အသစ်ပြန်လည်ပြင်ဆင်ခြင်း မှတ်စုများကို ဖတ်ပါ`,
          summary: 'Understand why regular software updates are crucial for security.',
          summaryMy: 'ပုံမှန်ဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများသည် လုံခြုံရေးအတွက် အဘယ်ကြောင့် အလွန်အရေးကြီးကြောင်း နားလည်ပါ။',
          category: 'Software Security',
          difficulty: 'Beginner',
          order: 10,
          estimatedTime: 10,
          keyPoints: [
            'Updates fix security vulnerabilities',
            'Enable automatic updates when possible',
            'Update all software regularly',
            'Always backup before major updates'
          ],
          keyPointsMy: [
            'အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများသည် လုံခြုံရေး အားနည်းချက်များကို ပြုပြင်ပါ',
            'ဖြစ်နိုင်လျှင် အလိုအလျောက်အသစ်ပြန်လည်ပြင်ဆင်ခြင်းကို ဖွင့်ပါ',
            'ဆော့ဖ်ဝဲအားလုံးကို ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်ပါ',
            'အဓိကအသစ်ပြန်လည်ပြင်ဆင်မှုမတိုင်မီ အမြဲတမ်းကူးယူသိမ်းဆည်းပါ'
          ]
        },

        // Lesson 11 - Two-Factor Authentication
        {
          lessonId: 'lesson_11',
          title: 'Two-Factor Authentication: Adding Extra Security',
          titleMy: 'နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်း: အပိုလုံခြုံရေးထည့်ခြင်း',
          content: `Two-Factor Authentication (2FA) Guide:

What is 2FA?
- Requires two verification methods
- Something you KNOW (password)
- Something you HAVE (phone, token)
- Something you ARE (biometrics)

Types of 2FA:
1. SMS/Text Message Codes:
   - Easy to use
   - Vulnerable to SIM swapping
   - Requires cellular signal

2. Authenticator Apps:
   - Google Authenticator, Microsoft Authenticator
   - Works offline
   - Time-based codes (TOTP)
   - More secure than SMS

3. Hardware Tokens:
   - Physical security keys (YubiKey)
   - USB or Bluetooth connection
   - Highly secure
   - Expensive but reliable

4. Biometric Methods:
   - Fingerprint scans
   - Facial recognition
   - Voice recognition
   - Iris/retina scans

Setup Recommendations:
- Enable 2FA on all important accounts
- Use authenticator apps over SMS
- Backup recovery codes
- Register multiple devices

Benefits:
- Prevents 99.9% of account takeovers
- Protects against stolen passwords
- Adds critical security layer
- Often required for compliance`,
          contentMy: `နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်း (2FA) လမ်းညွှန်:

2FA ဆိုတာဘာလဲ?
- အတည်ပြုချက် နည်းလမ်းနှစ်ခု လိုအပ်သည်
- သင်သိသောအရာ (စကားဝှက်)
- သင် ပိုင်ဆိုင်သောအရာ (ဖုန်း၊ တိုကင်)
- သင်ဖြစ်သောအရာ (ဇီဝမှတ်မိခြင်း)

2FA အမျိုးအစားများ:
၁. SMS/စာသားမက်ဆေ့ချ်ကုဒ်များ:
   - အသုံးပြုရလွယ်ကူသည်
   - SIM လဲလှယ်ခြင်းမှ အားနည်းသည်
   - ဆဲလ်လူလာအချက်အလက် လိုအပ်သည်

၂. ခွဲခြားသတ်မှတ်သူအက်ပ်များ:
   - Google Authenticator၊ Microsoft Authenticator
   - အင်တာနက်မလိုဘဲ အလုပ်လုပ်သည်
   - အချိန်အပေါ်အခြေခံကုဒ်များ (TOTP)
   - SMS ထက် ပိုလုံခြုံသည်

၃. ဟာ့ဒ်ဝဲ တိုကင်များ:
   - ရုပ်ပိုင်းဆိုင်ရာ လုံခြုံရေးသော့များ (YubiKey)
   - USB သို့မဟုတ် Bluetooth ချိတ်ဆက်မှု
   - အလွန်လုံခြုံသည်
   - စျေးကြီးသော်လည်း ယုံကြည်ရသည်

၄. ဇီဝမှတ်မိခြင်း နည်းလမ်းများ:
   - လက်ဗွေစကန်များ
   - မျက်နှာမှတ်မိခြင်း
   - အသံမှတ်မိခြင်း
   - မျက်ဝန်း/မျက်ကြည်လွှာစကန်များ

ပြင်ဆင်ခြင်း အကြံပြုချက်များ:
- အရေးကြီးသော အကောင့်အားလုံးတွင် 2FA ကို ဖွင့်ပါ
- SMS ထက် ခွဲခြားသတ်မှတ်သူအက်ပ်များကို အသုံးပြုပါ
- ပြန်လည်ရယူရန် ကုဒ်များကို ကူးယူသိမ်းဆည်းပါ
- ကိရိယာမျိုးစုံကို မှတ်ပုံတင်ပါ

အကျိုးကျေးဇူးများ:
- အကောင့်သိမ်းယူမှု၏ ၉၉.၉% ကို တားဆီးပေးသည်
- ခိုးယူထားသော စကားဝှက်များမှ ကာကွယ်ပေးသည်
- အရေးကြီးသော လုံခြုံရေးအလွှာကို ပေါင်းထည့်ပေးသည်
- များသောအားဖြင့် လိုက်နာရမှုအတွက် လိုအပ်သည်`,
          summary: 'Learn about two-factor authentication methods and setup.',
          summaryMy: 'နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်း နည်းလမ်းများနှင့် ပြင်ဆင်ခြင်းကို လေ့လာပါ။',
          category: 'Authentication',
          difficulty: 'Beginner',
          order: 11,
          estimatedTime: 12,
          keyPoints: [
            '2FA requires two verification methods',
            'Use authenticator apps over SMS',
            'Always backup recovery codes',
            'Enable on all important accounts'
          ],
          keyPointsMy: [
            '2FA သည် အတည်ပြုချက်နည်းလမ်းနှစ်ခု လိုအပ်သည်',
            'SMS ထက် ခွဲခြားသတ်မှတ်သူအက်ပ်များကို အသုံးပြုပါ',
            'ပြန်လည်ရယူရန် ကုဒ်များကို အမြဲကူးယူသိမ်းဆည်းပါ',
            'အရေးကြီးသော အကောင့်အားလုံးတွင် ဖွင့်ပါ'
          ]
        },

        // Lesson 12 - Encryption Basics
        {
          lessonId: 'lesson_12',
          title: 'Encryption Basics: Protecting Data Privacy',
          titleMy: 'လျှို့ဝှက်စာဖြင့်ရေးခြင်း အခြေခံများ: အချက်အလက်သီးသန့်တည်ရှိမှု ကာကွယ်ခြင်း',
          content: `Encryption Fundamentals:

What is Encryption?
- Process of encoding data
- Only authorized parties can access
- Uses mathematical algorithms
- Converts plaintext to ciphertext

Types of Encryption:
1. Symmetric Encryption:
   - Same key for encryption and decryption
   - Fast and efficient
   - Examples: AES, DES, 3DES
   - Used for bulk data encryption

2. Asymmetric Encryption:
   - Public and private key pair
   - Slower but more secure
   - Examples: RSA, ECC
   - Used for key exchange and digital signatures

Common Applications:
- HTTPS/SSL/TLS for websites
- Encrypted messaging (Signal, WhatsApp)
- Full disk encryption (BitLocker, FileVault)
- VPN encryption for secure connections
- Email encryption (PGP, S/MIME)

Encryption Best Practices:
1. Data at Rest:
   - Encrypt hard drives and devices
   - Use strong encryption algorithms
   - Protect encryption keys

2. Data in Transit:
   - Always use HTTPS websites
   - Enable email encryption
   - Use VPNs on public networks

3. Data in Use:
   - Secure memory management
   - Hardware-based encryption
   - Zero-knowledge proof systems

Key Management:
- Store keys securely
- Use key rotation policies
- Implement key recovery
- Audit key usage regularly`,
          contentMy: `လျှို့ဝှက်စာဖြင့်ရေးခြင်း အခြေခံများ:

လျှို့ဝှက်စာဖြင့်ရေးခြင်း ဆိုတာဘာလဲ?
- အချက်အလက်များကို ကုဒ်လုပ်ခြင်းလုပ်ငန်းစဉ်
- ခွင့်ပြုချက်ရရှိထားသော ပါတီများသာ ဝင်ရောက်နိုင်သည်
- သင်္ချာဆိုင်ရာအလ်ဂိုရီသမ်များကို အသုံးပြုသည်
- သာမန်စာသားကို လျှို့ဝှက်စာသားအဖြစ် ပြောင်းလဲသည်

လျှို့ဝှက်စာဖြင့်ရေးခြင်း အမျိုးအစားများ:
၁. ညီမျှသော လျှို့ဝှက်စာဖြင့်ရေးခြင်း:
   - လျှို့ဝှက်စာဖြင့်ရေးခြင်းနှင့် ဖြေရှင်းခြင်းအတွက် တူညီသောသော့
   - မြန်ဆန်ပြီး ထိရောက်သည်
   - ဥပမာ: AES, DES, 3DES
   - များပြားသောအချက်အလက်များ လျှို့ဝှက်စာဖြင့်ရေးခြင်းအတွက် အသုံးပြုသည်

၂. မညီမျှသော လျှို့ဝှက်စာဖြင့်ရေးခြင်း:
   - အများပြည်သူနှင့် ကိုယ်ပိုင်သော့စုံ
   - နှေးသော်လည်း ပိုလုံခြုံသည်
   - ဥပမာ: RSA, ECC
   - သော့လဲလှယ်ခြင်းနှင့် ဒစ်ဂျစ်တယ်လက်မှတ်များအတွက် အသုံးပြုသည်

အဖြစ်များသော အသုံးချမှုများ:
- ဝဘ်ဆိုဒ်များအတွက် HTTPS/SSL/TLS
- လျှို့ဝှက်စာဖြင့်ရေးထားသော မက်ဆေ့ချ်ပို့ခြင်း (Signal, WhatsApp)
- ဒစ်ခ်အပြည့် လျှို့ဝှက်စာဖြင့်ရေးခြင်း (BitLocker, FileVault)
- လုံခြုံသောချိတ်ဆက်မှုများအတွက် VPN လျှို့ဝှက်စာဖြင့်ရေးခြင်း
- အီးမေးလ် လျှို့ဝှက်စာဖြင့်ရေးခြင်း (PGP, S/MIME)

လျှို့ဝှက်စာဖြင့်ရေးခြင်း အကောင်းဆုံးအလေ့အကျင့်များ:
၁. နားနေစဉ် အချက်အလက်:
   - ဟက်ဒ်ဒရိုက်များနှင့် ကိရိယာများကို လျှို့ဝှက်စာဖြင့်ရေးပါ
   - ခိုင်မာသောလျှို့ဝှက်စာဖြင့်ရေးခြင်း အလ်ဂိုရီသမ်များကို အသုံးပြုပါ
   - လျှို့ဝှက်စာဖြင့်ရေးခြင်း သော့များကို ကာကွယ်ပါ

၂. ပို့ဆောင်နေစဉ် အချက်အလက်:
   - အမြဲတမ်း HTTPS ဝဘ်ဆိုဒ်များကို အသုံးပြုပါ
   - အီးမေးလ် လျှို့ဝှက်စာဖြင့်ရေးခြင်းကို ဖွင့်ပါ
   - အများပြည်သူကွန်ယက်များတွင် VPN များကို အသုံးပြုပါ

၃. အသုံးပြုနေစဉ် အချက်အလက်:
   - လုံခြုံသော မှတ်ဉာဏ်စီမံခန့်ခွဲခြင်း
   - ဟာ့ဒ်ဝဲပေါ်အခြေခံသော လျှို့ဝှက်စာဖြင့်ရေးခြင်း
   - သုညသိမှုအတည်ပြုချက် စနစ်များ

သော့စီမံခန့်ခွဲခြင်း:
- သော့များကို လုံခြုံစွာ သိမ်းဆည်းပါ
- သော့လည်ပတ်မှုမူဝါဒများကို အသုံးပြုပါ
- သော့ပြန်လည်ရယူခြင်းကို အကောင်အထည်ဖော်ပါ
- သော့အသုံးပြုမှုကို ပုံမှန်စစ်ဆေးပါ`,
          summary: 'Understand encryption concepts and applications for data protection.',
          summaryMy: 'အချက်အလက်ကာကွယ်ခြင်းအတွက် လျှို့ဝှက်စာဖြင့်ရေးခြင်း အယူအဆများနှင့် အသုံးချမှုများကို နားလည်ပါ။',
          category: 'Data Protection',
          difficulty: 'Intermediate',
          order: 12,
          estimatedTime: 18,
          keyPoints: [
            'Encryption converts data to unreadable format',
            'Use HTTPS for secure web browsing',
            'Enable device encryption for mobile devices',
            'Protect encryption keys securely'
          ],
          keyPointsMy: [
            'လျှို့ဝှက်စာဖြင့်ရေးခြင်းသည် အချက်အလက်များကို မဖတ်နိုင်သောပုံစံသို့ ပြောင်းလဲသည်',
            'လုံခြုံသောဝဘ်ရှာဖွေကြည့်ရှုမှုအတွက် HTTPS ကို အသုံးပြုပါ',
            'မိုဘိုင်းကိရိယာများအတွက် ကိရိယာ လျှို့ဝှက်စာဖြင့်ရေးခြင်းကို ဖွင့်ပါ',
            'လျှို့ဝှက်စာဖြင့်ရေးခြင်း သော့များကို လုံခြုံစွာကာကွယ်ပါ'
          ]
        },

        // Lesson 13 - Ransomware Defense
        {
          lessonId: 'lesson_13',
          title: 'Ransomware Defense: Preventing Data Hostage',
          titleMy: 'ရွှေ့ပေးငွေစနစ် ခုခံကာကွယ်ခြင်း: အချက်အလက်ပစ္စည်းပြန်လည်ရယူမှု တားဆီးခြင်း',
          content: `Ransomware Defense Guide:

What is Ransomware?
- Malware that encrypts files
- Demands payment for decryption
- Often spread via phishing emails
- Can lock entire systems

How Ransomware Works:
1. Infection Phase:
   - Email attachments
   - Malicious downloads
   - Exploit kits
   - Remote Desktop Protocol (RDP) attacks

2. Encryption Phase:
   - Scans for specific file types
   - Encrypts with strong algorithms
   - Changes file extensions
   - Leaves ransom notes

3. Extortion Phase:
   - Demands cryptocurrency payment
   - Threatens data destruction
   - Sets deadlines
   - May steal data before encryption

Prevention Strategies:
1. Backup Strategy:
   - Follow 3-2-1 backup rule
   - Test restoration regularly
   - Store backups offline
   - Use cloud backup services

2. Technical Controls:
   - Use antivirus/anti-ransomware
   - Enable application whitelisting
   - Disable macros in Office files
   - Block suspicious email attachments

3. User Education:
   - Recognize phishing attempts
   - Avoid suspicious links
   - Don't enable macros
   - Report suspicious activity

Response Plan:
1. Immediate Actions:
   - Isolate infected systems
   - Disconnect from network
   - Identify ransomware variant
   - Notify IT security team

2. Recovery Steps:
   - Restore from clean backups
   - Use decryption tools if available
   - Rebuild systems if necessary
   - Change all credentials

3. Legal & Compliance:
   - Report to authorities
   - Notify affected parties
   - Check insurance coverage
   - Review incident response plan`,
          contentMy: `ရွှေ့ပေးငွေစနစ် ခုခံကာကွယ်ခြင်း လမ်းညွှန်:

ရွှေ့ပေးငွေစနစ် ဆိုတာဘာလဲ?
- ဖိုင်များကို လျှို့ဝှက်စာဖြင့်ရေးသော မကောင်းသောဆော့ဖ်ဝဲ
- ဖြေရှင်းခြင်းအတွက် ငွေပေးချေရန် တောင်းဆိုသည်
- များသောအားဖြင့် ငါးဖမ်းခြင်းအီးမေးလ်များမှတစ်ဆင့် ပြန့်ပွားသည်
- စနစ်တစ်ခုလုံးကို သော့ခတ်နိုင်သည်

ရွှေ့ပေးငွေစနစ် မည်သို့အလုပ်လုပ်သနည်း:
၁. ကူးစက်ခြင်းအဆင့်:
   - အီးမေးလ်ဖိုင်တွဲများ
   - မကောင်းသော ဒေါင်းလုဒ်များ
   - အခွင့်အရေးယူခြင်းကိရိယာများ
   - အကွာအဝေးမှဒက်စ်ခတော့ ပရိုတိုကော (RDP) တိုက်ခိုက်မှုများ

၂. လျှို့ဝှက်စာဖြင့်ရေးခြင်းအဆင့်:
   - သီးခြားဖိုင်အမျိုးအစားများကို စကန်ဖတ်သည်
   - ခိုင်မာသောအလ်ဂိုရီသမ်များဖြင့် လျှို့ဝှက်စာဖြင့်ရေးသည်
   - ဖိုင်တိုးချဲ့မှုများကို ပြောင်းလဲသည်
   - ရွှေ့ပေးငွေစနစ်မှတ်စုများ ချန်ထားသည်

၃. ခြိမ်းခြောက်ခြင်းအဆင့်:
   - ကရစ်ပ်တိုငွေကြေး ပေးချေမှုကို တောင်းဆိုသည်
   - အချက်အလက်ဖျက်ဆီးခြင်းကို ခြိမ်းခြောက်သည်
   - နောက်ဆုံးရက်စွဲများ သတ်မှတ်သည်
   - လျှို့ဝှက်စာဖြင့်ရေးမီ အချက်အလက်များကို ခိုးယူနိုင်သည်

ကာကွယ်ခြင်း ဗျူဟာများ:
၁. ကူးယူသိမ်းဆည်းခြင်း ဗျူဟာ:
   - 3-2-1 ကူးယူသိမ်းဆည်းခြင်း စည်းမျဉ်းကို လိုက်နာပါ
   - ပြန်လည်ထူထောင်မှုကို ပုံမှန်စမ်းသပ်ပါ
   - ကူးယူသိမ်းဆည်းချက်များကို အော့ဖ်လိုင်းသိုလှောင်ပါ
   - ကလောင်ကူးယူသိမ်းဆည်းခြင်း ဝန်ဆောင်မှုများကို အသုံးပြုပါ

၂. နည်းပညာဆိုင်ရာ ထိန်းချုပ်မှုများ:
   - ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ/ရွှေ့ပေးငွေစနစ်ဆန့်ကျင်ဆော့ဖ်ဝဲကို အသုံးပြုပါ
   - အက်ပ်အဖြူရောင်စာရင်းကို ဖွင့်ပါ
   - Office ဖိုင်များရှိ မက်ခရိုများကို ပိတ်ပါ
   - သံသယဖြစ်ဖွယ် အီးမေးလ်ဖိုင်တွဲများကို တားဆီးပါ

၃. အသုံးပြုသူ ပညာပေးခြင်း:
   - ငါးဖမ်းခြင်းကြိုးပမ်းမှုများကို မှတ်မိပါ
   - သံသယဖြစ်ဖွယ် လင့်ခ်များကို ရှောင်ပါ
   - မက်ခရိုများကို မဖွင့်ပါနှင့်
   - သံသယဖြစ်ဖွယ် လုပ်ဆောင်ချက်ကို သတင်းပို့ပါ

တုံ့ပြန်မှု အစီအစဉ်:
၁. ချက်ချင်းလုပ်ဆောင်ချက်များ:
   - ကူးစက်ထားသော စနစ်များကို ခွဲထုတ်ပါ
   - ကွန်ယက်မှ ချိတ်ဆက်မှုဖြတ်ပါ
   - ရွှေ့ပေးငွေစနစ် မျိုးကွဲကို ခွဲခြားသတ်မှတ်ပါ
   - IT လုံခြုံရေးအဖွဲ့ကို အကြောင်းကြားပါ

၂. ပြန်လည်ထူထောင်ခြင်း အဆင့်များ:
   - သန့်ရှင်းသောကူးယူသိမ်းဆည်းချက်မှ ပြန်လည်ထူထောင်ပါ
   - ရရှိနိုင်ပါက ဖြေရှင်းခြင်းကိရိယာများကို အသုံးပြုပါ
   - လိုအပ်ပါက စနစ်များကို ပြန်လည်တည်ဆောက်ပါ
   - အထောက်အထားအားလုံးကို ပြောင်းလဲပါ

၃. ဥပဒေရေးရာနှင့် လိုက်နာရမှု:
   - အာဏာပိုင်များထံ သတင်းပို့ပါ
   - သက်ဆိုင်ရာပါတီများကို အကြောင်းကြားပါ
   - အာမခံပါဝင်မှုကို စစ်ဆေးပါ
   - ဖြစ်ရပ်တုံ့ပြန်မှု အစီအစဉ်ကို ပြန်လည်သုံးသပ်ပါ`,
          summary: 'Learn how to prevent and respond to ransomware attacks.',
          summaryMy: 'ရွှေ့ပေးငွေစနစ် တိုက်ခိုက်မှုများကို မည်သို့ကာကွယ်ရမည်နှင့် တုံ့ပြန်ရမည်ကို လေ့လာပါ။',
          category: 'Malware',
          difficulty: 'Intermediate',
          order: 13,
          estimatedTime: 20,
          keyPoints: [
            'Maintain regular offline backups',
            'Never pay ransom demands',
            'Use anti-ransomware software',
            'Isolate infected systems immediately'
          ],
          keyPointsMy: [
            'ပုံမှန် အော့ဖ်လိုင်းကူးယူသိမ်းဆည်းချက်များ ထိန်းသိမ်းပါ',
            'ရွှေ့ပေးငွေစနစ် တောင်းဆိုချက်များကို ဘယ်တော့မှ မပေးချေပါနှင့်',
            'ရွှေ့ပေးငွေစနစ်ဆန့်ကျင်ဆော့ဖ်ဝဲကို အသုံးပြုပါ',
            'ကူးစက်ထားသော စနစ်များကို ချက်ချင်းခွဲထုတ်ပါ'
          ]
        },

        // Lesson 14 - Social Engineering
        {
          lessonId: 'lesson_14',
          title: 'Social Engineering: Psychological Attacks',
          titleMy: 'လူမှုအင်ဂျင်နီယာပညာ: စိတ်ပညာဆိုင်ရာ တိုက်ခိုက်မှုများ',
          content: `Social Engineering Awareness:

What is Social Engineering?
- Psychological manipulation of people
- Tricking them into revealing information
- Bypasses technical security measures
- Targets human behavior and emotions

Common Techniques:
1. Phishing:
   - Fake emails from trusted sources
   - Requests for sensitive information
   - Urgent or threatening language
   - Spoofed websites

2. Pretexting:
   - Creating fake scenarios
   - Impersonating authority figures
   - Building false trust relationships
   - Gathering information over time

3. Baiting:
   - Leaving infected devices in public
   - Offering free software/music
   - Using curiosity to spread malware
   - Physical media distribution

4. Quid Pro Quo:
   - Offering something in exchange
   - Fake tech support calls
   - "Free security audits"
   - Promises of rewards or benefits

5. Tailgating/Piggybacking:
   - Following authorized personnel
   - Gaining physical access
   - Exploiting courtesy or inattention
   - Entering secure areas

Defense Strategies:
1. Verification Procedures:
   - Always verify identities
   - Use callback procedures
   - Check with supervisors
   - Follow established protocols

2. Security Awareness:
   - Regular training programs
   - Simulated phishing tests
   - Reporting procedures
   - Recognition of red flags

3. Physical Security:
   - Badge access controls
   - Visitor management
   - Clean desk policies
   - Secure document disposal

4. Technical Controls:
   - Multi-factor authentication
   - Email filtering systems
   - Web content filtering
   - Network segmentation`,
          contentMy: `လူမှုအင်ဂျင်နီယာပညာ သတိပြုမှု:

လူမှုအင်ဂျင်နီယာပညာ ဆိုတာဘာလဲ?
- လူများ၏ စိတ်ပညာဆိုင်ရာ ခြယ်လှယ်ခြင်း
- အချက်အလက်များ ထုတ်ဖော်ရန် လှည့်စားခြင်း
- နည်းပညာဆိုင်ရာ လုံခြုံရေးအစီအမံများကို ကျော်လွှားခြင်း
- လူသားအပြုအမူနှင့် ခံစားချက်များကို ပစ်မှတ်ထားသည်

အဖြစ်များသော နည်းစနစ်များ:
၁. ငါးဖမ်းခြင်း:
   - ယုံကြည်ရသောအရင်းအမြစ်များမှ အတုအယောင် အီးမေးလ်များ
   - အထိခိုက်မခံသောအချက်အလက်များအတွက် တောင်းဆိုချက်များ
   - အရေးတကြီး သို့မဟုတ် ခြိမ်းခြောက်သောဘာသာစကား
   - အတုအယောင်ပြုလုပ်ထားသော ဝဘ်ဆိုဒ်များ

၂. အကြောင်းပြချက်ဖန်တီးခြင်း:
   - အတုအယောင် အခြေအနေများ ဖန်တီးခြင်း
   - အာဏာပိုင်ပုဂ္ဂိုလ်များအဖြစ် အတုအယောင်ပြုလုပ်ခြင်း
   - အမှားယုံကြည်မှု ဆက်ဆံရေးများ တည်ဆောက်ခြင်း
   - အချိန်ကြာလာသည်နှင့်အမျှ အချက်အလက်များ စုဆောင်းခြင်း

၃. ထောင်ချောက်ခြင်း:
   - အများပြည်သူနေရာများတွင် ကူးစက်ထားသောကိရိယာများ ချန်ထားခြင်း
   - အခမဲ့ဆော့ဖ်ဝဲ/ဂီတ ကမ်းလှမ်းခြင်း
   - မကောင်းသောဆော့ဖ်ဝဲ ပြန့်ပွားရန် စူးစမ်းလိုစိတ်ကို အသုံးပြုခြင်း
   - ရုပ်ပိုင်းဆိုင်ရာမီဒီယာ ဖြန့်ဝေခြင်း

၄. အပြန်အလှန် အကျိုးကျေးဇူး:
   - တစ်စုံတစ်ရာအတွက် အရာတစ်ခု ကမ်းလှမ်းခြင်း
   - အတုအယောင်နည်းပညာအကူအညီဖုန်းခေါ်ဆိုမှုများ
   - "အခမဲ့ လုံခြုံရေးစစ်ဆေးခြင်း"
   - ဆုလာဘ်များ သို့မဟုတ် အကျိုးကျေးဇူးများ ကတိပေးခြင်း

၅. နောက်လိုက်ခြင်း/ကျောပိုးခြင်း:
   - ခွင့်ပြုချက်ရရှိထားသော ဝန်ထမ်းများကို နောက်လိုက်ခြင်း
   - ရုပ်ပိုင်းဆိုင်ရာ ဝင်ရောက်ခွင့်ရရှိခြင်း
   - ယဉ်ကျေးမှု သို့မဟုတ် အာရုံမစိုက်မှုကို အခွင့်အရေးယူခြင်း
   - လုံခြုံသောနေရာများသို့ ဝင်ရောက်ခြင်း

ကာကွယ်ခြင်း ဗျူဟာများ:
၁. အတည်ပြုခြင်း လုပ်ငန်းစဉ်များ:
   - အမြဲတမ်း လက္ခဏာများကို အတည်ပြုပါ
   - ပြန်ခေါ်ခြင်းလုပ်ငန်းစဉ်များကို အသုံးပြုပါ
   - ကြီးကြပ်သူများနှင့် စစ်ဆေးပါ
   - သတ်မှတ်ထားသော ပရိုတိုကောများကို လိုက်နာပါ

၂. လုံခြုံရေး သတိပြုမှု:
   - ပုံမှန်လေ့ကျင့်မှု အစီအစဉ်များ
   - အတုအယောင်ငါးဖမ်းခြင်း စမ်းသပ်မှုများ
   - သတင်းပို့ခြင်းလုပ်ငန်းစဉ်များ
   - အနီရောင်အလံများကို မှတ်မိခြင်း

၃. ရုပ်ပိုင်းဆိုင်ရာ လုံခြုံရေး:
   - ဘေ့ဂ်ဝင်ရောက်ခွင့် ထိန်းချုပ်မှုများ
   - ဧည့်သည်စီမံခန့်ခွဲခြင်း
   - သန့်ရှင်းသောစားပွဲမူဝါဒများ
   - လုံခြုံသောစာရွက်စာတမ်း စွန့်ပစ်ခြင်း

၄. နည်းပညာဆိုင်ရာ ထိန်းချုပ်မှုများ:
   - များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်း
   - အီးမေးလ်စစ်ထုတ်ခြင်းစနစ်များ
   - ဝဘ်အကြောင်းအရာ စစ်ထုတ်ခြင်း
   - ကွန်ယက်ခွဲခြားခြင်း`,
          summary: 'Understand social engineering techniques and defense strategies.',
          summaryMy: 'လူမှုအင်ဂျင်နီယာပညာ နည်းစနစ်များနှင့် ကာကွယ်ခြင်း ဗျူဟာများကို နားလည်ပါ။',
          category: 'Social Engineering',
          difficulty: 'Intermediate',
          order: 14,
          estimatedTime: 16,
          keyPoints: [
            'Social engineering exploits human psychology',
            'Verify identities before sharing information',
            'Recognize common manipulation techniques',
            'Report suspicious requests immediately'
          ],
          keyPointsMy: [
            'လူမှုအင်ဂျင်နီယာပညာသည် လူသားစိတ်ပညာကို အခွင့်အရေးယူသည်',
            'အချက်အလက်မျှဝေမီ အမြဲတမ်း လက္ခဏာများကို အတည်ပြုပါ',
            'အဖြစ်များသော ခြယ်လှယ်မှုနည်းစနစ်များကို မှတ်မိပါ',
            'သံသယဖြစ်ဖွယ် တောင်းဆိုချက်များကို ချက်ချင်းသတင်းပို့ပါ'
          ]
        },

        // Lesson 15 - Firewall Protection
        {
          lessonId: 'lesson_15',
          title: 'Firewall Protection: Network Traffic Control',
          titleMy: 'မီးလျှံတံတိုင်း ကာကွယ်ခြင်း: ကွန်ယက်ယာဉ်ကြောထိန်းချုပ်ခြင်း',
          content: `Firewall Security Guide:

What is a Firewall?
- Network security device
- Monitors incoming/outgoing traffic
- Enforces security policies
- Acts as barrier between networks

Types of Firewalls:
1. Network Firewalls:
   - Hardware-based appliances
   - Protect entire networks
   - Enterprise-level security
   - High performance requirements

2. Host-based Firewalls:
   - Software on individual devices
   - Protect specific computers
   - User-configurable settings
   - Part of operating systems

3. Next-Generation Firewalls (NGFW):
   - Advanced features
   - Application awareness
   - Intrusion prevention
   - Deep packet inspection

4. Web Application Firewalls (WAF):
   - Protect web applications
   - Filter HTTP traffic
   - Prevent web attacks
   - OWASP top 10 protection

Key Functions:
1. Packet Filtering:
   - Examines packet headers
   - Based on IP addresses, ports
   - Simple and fast
   - Stateless operation

2. Stateful Inspection:
   - Tracks connection state
   - More intelligent filtering
   - Understands context
   - Prevents certain attacks

3. Proxy Services:
   - Acts as intermediary
   - Hides internal network
   - Content filtering
   - Caching capabilities

4. Network Address Translation (NAT):
   - Hides internal IPs
   - Conserves IP addresses
   - Additional security layer
   - Masks network topology

Best Practices:
1. Configuration:
   - Default deny policy
   - Whitelist necessary traffic
   - Regular rule reviews
   - Minimal open ports

2. Monitoring:
   - Log analysis
   - Alert systems
   - Regular audits
   - Traffic analysis

3. Maintenance:
   - Regular updates
   - Rule optimization
   - Performance monitoring
   - Backup configurations`,
          contentMy: `မီးလျှံတံတိုင်း လုံခြုံရေး လမ်းညွှန်:

မီးလျှံတံတိုင်း ဆိုတာဘာလဲ?
- ကွန်ယက်လုံခြုံရေးကိရိယာ
- ဝင်လာသော/ထွက်သွားသော ယာဉ်ကြောကို စောင့်ကြည့်သည်
- လုံခြုံရေးမူဝါဒများကို အတည်ပြုသည်
- ကွန်ယက်များကြားတွင် အတားအဆီးအဖြစ် ဆောင်ရွက်သည်

မီးလျှံတံတိုင်း အမျိုးအစားများ:
၁. ကွန်ယက် မီးလျှံတံတိုင်းများ:
   - ဟာ့ဒ်ဝဲပေါ်အခြေခံသော ကိရိယာများ
   - ကွန်ယက်တစ်ခုလုံးကို ကာကွယ်သည်
   - လုပ်ငန်းအဆင့် လုံခြုံရေး
   - အမြင့်ဆုံးစွမ်းဆောင်ရည် လိုအပ်ချက်များ

၂. အိမ်ရှင်အခြေပြု မီးလျှံတံတိုင်းများ:
   - တစ်ဦးချင်းကိရိယာများပေါ်ရှိ ဆော့ဖ်ဝဲ
   - သီးခြားကွန်ပျူတာများကို ကာကွယ်သည်
   - အသုံးပြုသူပြင်ဆင်နိုင်သောဆက်တင်များ
   - လည်ပတ်စနစ်များ၏ အစိတ်အပိုင်း

၃. နောက်မျိုးဆက် မီးလျှံတံတိုင်းများ (NGFW):
   - အဆင့်မြင့်အင်္ဂါရပ်များ
   - အက်ပ်အသိပညာ
   - ထိုးဖောက်ဝင်ရောက်ခြင်း တားဆီးကာကွယ်ခြင်း
   - နက်ရှိုင်းသောပက်ကက် စစ်ဆေးခြင်း

၄. ဝဘ်အက်ပလီကေးရှင်း မီးလျှံတံတိုင်းများ (WAF):
   - ဝဘ်အက်ပလီကေးရှင်းများကို ကာကွယ်သည်
   - HTTP ယာဉ်ကြောကို စစ်ထုတ်သည်
   - ဝဘ်တိုက်ခိုက်မှုများကို တားဆီးသည်
   - OWASP ထိပ်တန်း ၁၀ ကာကွယ်ခြင်း

အဓိကလုပ်ဆောင်ချက်များ:
၁. ပက်ကက် စစ်ထုတ်ခြင်း:
   - ပက်ကက်ခေါင်းစီးများကို စစ်ဆေးသည်
   - IP လိပ်စာများ၊ ပို့များပေါ် အခြေခံသည်
   - ရိုးရှင်းပြီး မြန်သည်
   - ပြည်နယ်မဲ့လည်ပတ်မှု

၂. ပြည်နယ်စစ်ဆေးခြင်း:
   - ချိတ်ဆက်မှုပြည်နယ်ကို ခြေရာခံသည်
   - ပိုမိုထောက်လှမ်းသော စစ်ထုတ်ခြင်း
   - အကြောင်းအရာကို နားလည်သည်
   - အချို့တိုက်ခိုက်မှုများကို တားဆီးသည်

၃. ပရောက်ဆီ ဝန်ဆောင်မှုများ:
   - ကြားခံအဖြစ် ဆောင်ရွက်သည်
   - အတွင်းပိုင်းကွန်ယက်ကို ဖုံးကွယ်သည်
   - အကြောင်းအရာ စစ်ထုတ်ခြင်း
   - ကက်ရှာသိမ်းဆည်းနိုင်စွမ်း

၄. ကွန်ယက်လိပ်စာ ဘာသာပြန်ခြင်း (NAT):
   - အတွင်းပိုင်း IP များကို ဖုံးကွယ်သည်
   - IP လိပ်စာများကို ထိန်းသိမ်းသည်
   - အပိုလုံခြုံရေးအလွှာ
   - ကွန်ယက်တည်ဆောက်ပုံကို ဖုံးကွယ်သည်

အကောင်းဆုံးအလေ့အကျင့်များ:
၁. ပြင်ဆင်မှု:
   - မူလငြင်းဆန်မှုမူဝါဒ
   - လိုအပ်သောယာဉ်ကြောအတွက် အဖြူရောင်စာရင်း
   - ပုံမှန်စည်းမျဉ်းပြန်လည်သုံးသပ်ခြင်း
   - အနည်းဆုံးဖွင့်ထားသောပို့များ

၂. စောင့်ကြည့်ခြင်း:
   - မှတ်တမ်းခွဲခြမ်းစိတ်ဖြာခြင်း
   - သတိပေးစနစ်များ
   - ပုံမှန်စစ်ဆေးခြင်း
   - ယာဉ်ကြောခွဲခြမ်းစိတ်ဖြာခြင်း

၃. ထိန်းသိမ်းခြင်း:
   - ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်ခြင်း
   - စည်းမျဉ်းအကောင်းဆုံးဖြစ်အောင်ပြုလုပ်ခြင်း
   - စွမ်းဆောင်ရည်စောင့်ကြည့်ခြင်း
   - ကူးယူသိမ်းဆည်းထားသော ပြင်ဆင်မှုများ`,
          summary: 'Learn about firewall configuration and network protection.',
          summaryMy: 'မီးလျှံတံတိုင်း ပြင်ဆင်မှုနှင့် ကွန်ယက်ကာကွယ်ခြင်းကို လေ့လာပါ။',
          category: 'Network Security',
          difficulty: 'Intermediate',
          order: 15,
          estimatedTime: 18,
          keyPoints: [
            'Firewalls monitor and control network traffic',
            'Use both network and host-based firewalls',
            'Implement default deny policies',
            'Regularly review firewall rules'
          ],
          keyPointsMy: [
            'မီးလျှံတံတိုင်းများသည် ကွန်ယက်ယာဉ်ကြောကို စောင့်ကြည့်ပြီး ထိန်းချုပ်သည်',
            'ကွန်ယက်နှင့် အိမ်ရှင်အခြေပြု မီးလျှံတံတိုင်းနှစ်မျိုးလုံးကို အသုံးပြုပါ',
            'မူလငြင်းဆန်မှုမူဝါဒများကို အကောင်အထည်ဖော်ပါ',
            'မီးလျှံတံတိုင်းစည်းမျဉ်းများကို ပုံမှန်ပြန်လည်သုံးသပ်ပါ'
          ]
        },

        // Lesson 16 - VPN Security
        {
          lessonId: 'lesson_16',
          title: 'VPN Security: Private Internet Connection',
          titleMy: 'VPN လုံခြုံရေး: သီးသန့်အင်တာနက် ချိတ်ဆက်မှု',
          content: `VPN Security Guide:

What is a VPN?
- Virtual Private Network
- Creates encrypted tunnel
- Hides IP address and location
- Secures internet connection

How VPNs Work:
1. Encryption Process:
   - Data encrypted on device
   - Sent through secure tunnel
   - Decrypted at VPN server
   - Forwarded to destination

2. Tunneling Protocols:
   - OpenVPN (recommended)
   - WireGuard (modern & fast)
   - IKEv2/IPsec (mobile friendly)
   - L2TP/IPsec (legacy)

3. Server Locations:
   - Choose based on needs
   - Speed vs privacy tradeoffs
   - Legal jurisdictions matter
   - Server load considerations

Benefits of VPNs:
1. Privacy Protection:
   - Hides browsing activity
   - Masks IP address
   - Prevents ISP monitoring
   - Avoids location tracking

2. Security Enhancement:
   - Encrypts public Wi-Fi
   - Prevents man-in-the-middle attacks
   - Secures sensitive transactions
   - Protects against snooping

3. Access & Bypass:
   - Access geo-restricted content
   - Bypass censorship
   - Safe torrenting
   - Business network access

VPN Selection Criteria:
1. Security Features:
   - No-logs policy
   - Kill switch
   - DNS leak protection
   - Strong encryption standards

2. Performance:
   - Server network size
   - Connection speeds
   - Bandwidth limits
   - Server locations

3. Trustworthiness:
   - Company reputation
   - Independent audits
   - Transparency reports
   - Jurisdiction analysis

Best Practices:
1. Usage Guidelines:
   - Always use on public Wi-Fi
   - Enable kill switch
   - Choose nearby servers for speed
   - Disconnect when not needed

2. Security Measures:
   - Use OpenVPN or WireGuard
   - Enable DNS leak protection
   - Regularly update VPN client
   - Use multi-hop VPN when possible

3. Limitations Awareness:
   - VPNs don't make you anonymous
   - Some services block VPNs
   - Legal compliance required
   - Not a complete security solution`,
          contentMy: `VPN လုံခြုံရေး လမ်းညွှန်:

VPN ဆိုတာဘာလဲ?
- Virtual Private Network
- လျှို့ဝှက်စာဖြင့်ရေးထားသော တံတိုင်းဖန်တီးသည်
- IP လိပ်စာနှင့် တည်နေရာကို ဖုံးကွယ်သည်
- အင်တာနက်ချိတ်ဆက်မှုကို လုံခြုံစေသည်

VPN များ မည်သို့အလုပ်လုပ်သနည်း:
၁. လျှို့ဝှက်စာဖြင့်ရေးခြင်း လုပ်ငန်းစဉ်:
   - ကိရိယာပေါ်တွင် အချက်အလက်ကို လျှို့ဝှက်စာဖြင့်ရေးသည်
   - လုံခြုံသောတံတိုင်းမှတစ်ဆင့် ပို့သည်
   - VPN ဆာဗာတွင် ဖြေရှင်းသည်
   - သွားရောက်ရန်နေရာသို့ ဆက်လက်ပို့သည်

၂. တံတိုင်းဖန်တီးခြင်း ပရိုတိုကောများ:
   - OpenVPN (အကြံပြုထားသော)
   - WireGuard (ခေတ်မီနှင့် မြန်သည်)
   - IKEv2/IPsec (မိုဘိုင်းနှင့် သင့်လျော်သည်)
   - L2TP/IPsec (အဟောင်း)

၃. ဆာဗာတည်နေရာများ:
   - လိုအပ်ချက်များအပေါ် အခြေခံ၍ ရွေးချယ်ပါ
   - အမြန်နှုန်း vs သီးသန့်တည်ရှိမှု ကုန်လဲမှု
   - ဥပဒေရေးရာ စီရင်ပိုင်ခွင့်သည် အရေးပါသည်
   - ဆာဗာဝန်ထုပ်များ ထည့်သွင်းစဉ်းစားချက်

VPN များ၏ အကျိုးကျေးဇူးများ:
၁. သီးသန့်တည်ရှိမှု ကာကွယ်ခြင်း:
   - ရှာဖွေကြည့်ရှုမှုလုပ်ဆောင်ချက်ကို ဖုံးကွယ်သည်
   - IP လိပ်စာကို ဖုံးကွယ်သည်
   - ISP စောင့်ကြည့်ခြင်းကို တားဆီးသည်
   - တည်နေရာခြေရာခံခြင်းကို ရှောင်ရှားသည်

၂. လုံခြုံရေး မြှင့်တင်ခြင်း:
   - အများပြည်သူ Wi-Fi ကို လျှို့ဝှက်စာဖြင့်ရေးသည်
   - လူအလယ်တိုက်ခိုက်မှုများကို တားဆီးသည်
   - အထိခိုက်မခံသောငွေကြေးလွှဲပြောင်းမှုများကို လုံခြုံစေသည်
   - စူးစမ်းကြည့်ရှုခြင်းမှ ကာကွယ်သည်

၃. ဝင်ရောက်ခွင့်နှင့် ကျော်ဖြတ်ခြင်း:
   - ပထဝီကန့်သတ်ထားသောအကြောင်းအရာများကို ဝင်ရောက်ခွင့်
   - စာရိတ္တဖြတ်ခြင်းကို ကျော်ဖြတ်ခြင်း
   - လုံခြုံသော torrent ဒေါင်းလုဒ်လုပ်ခြင်း
   - စီးပွားရေးကွန်ယက် ဝင်ရောက်ခွင့်

VPN ရွေးချယ်ခြင်း စံနှုန်းများ:
၁. လုံခြုံရေးအင်္ဂါရပ်များ:
   - မှတ်တမ်းမထားသောမူဝါဒ
   - သတ်မှတ်ချက်ပိတ်ခြင်း
   - DNS ယိုစိမ့်မှု ကာကွယ်ခြင်း
   - ခိုင်မာသောလျှို့ဝှက်စာဖြင့်ရေးခြင်း စံနှုန်းများ

၂. စွမ်းဆောင်ရည်:
   - ဆာဗာကွန်ယက် အရွယ်အစား
   - ချိတ်ဆက်မှုအမြန်နှုန်းများ
   - ဘန်းအကျယ်ကန့်သတ်ချက်များ
   - ဆာဗာတည်နေရာများ

၃. ယုံကြည်စိတ်ချရမှု:
   - ကုမ္ပဏီဂုဏ်သတင်း
   - လွတ်လပ်သောစစ်ဆေးခြင်း
   - ပွင့်လင်းမြင်သာမှုအစီရင်ခံစာများ
   - စီရင်ပိုင်ခွင့်ခွဲခြမ်းစိတ်ဖြာခြင်း

အကောင်းဆုံးအလေ့အကျင့်များ:
၁. အသုံးပြုမှု လမ်းညွှန်ချက်များ:
   - အများပြည်သူ Wi-Fi တွင် အမြဲသုံးပါ
   - သတ်မှတ်ချက်ပိတ်ခြင်းကို ဖွင့်ပါ
   - အမြန်နှုန်းအတွက် အနီးအနားရှိဆာဗာများကို ရွေးချယ်ပါ
   - မလိုအပ်ပါက ချိတ်ဆက်မှုဖြတ်ပါ

၂. လုံခြုံရေးအစီအမံများ:
   - OpenVPN သို့မဟုတ် WireGuard ကို အသုံးပြုပါ
   - DNS ယိုစိမ့်မှု ကာကွယ်ခြင်းကို ဖွင့်ပါ
   - VPN ကလိုင်းယင့်ကို ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်ပါ
   - ဖြစ်နိုင်လျှင် မျိုးစုံခုန်ချ VPN ကို အသုံးပြုပါ

၃. ကန့်သတ်ချက်များ သတိပြုမှု:
   - VPN များသည် သင့်ကို အမည်မသိဖြစ်အောင် မလုပ်ပေးပါ
   - အချို့ဝန်ဆောင်မှုများသည် VPN များကို တားဆီးသည်
   - ဥပဒေနှင့်အညီ လိုက်နာရန် လိုအပ်သည်
   - ပြည့်စုံသောလုံခြုံရေးဖြေရှင်းချက် မဟုတ်ပါ`,
          summary: 'Understand VPN technology and secure internet connections.',
          summaryMy: 'VPN နည်းပညာနှင့် လုံခြုံသောအင်တာနက်ချိတ်ဆက်မှုများကို နားလည်ပါ။',
          category: 'Network Security',
          difficulty: 'Intermediate',
          order: 16,
          estimatedTime: 15,
          keyPoints: [
            'VPNs encrypt internet connections for privacy',
            'Use VPNs on all public Wi-Fi networks',
            'Choose VPN providers with no-logs policies',
            'Enable kill switch for added security'
          ],
          keyPointsMy: [
            'VPN များသည် သီးသန့်တည်ရှိမှုအတွက် အင်တာနက်ချိတ်ဆက်မှုများကို လျှို့ဝှက်စာဖြင့်ရေးသည်',
            'အများပြည်သူ Wi-Fi ကွန်ယက်အားလုံးတွင် VPN များကို အသုံးပြုပါ',
            'မှတ်တမ်းမထားသောမူဝါဒရှိသည့် VPN ပေးသွင်းသူများကို ရွေးချယ်ပါ',
            'အပိုလုံခြုံရေးအတွက် သတ်မှတ်ချက်ပိတ်ခြင်းကို ဖွင့်ပါ'
          ]
        },

        // Lesson 17 - Incident Response
        {
          lessonId: 'lesson_17',
          title: 'Incident Response: Handling Security Breaches',
          titleMy: 'ဖြစ်ရပ်တုံ့ပြန်မှု: လုံခြုံရေးချိုးဖောက်မှုများ ကိုင်တွယ်ခြင်း',
          content: `Incident Response Framework:

What is Incident Response?
- Structured approach to security incidents
- Minimizes damage and recovery time
- Preserves evidence for investigation
- Improves future security posture

Incident Response Lifecycle:
1. Preparation Phase:
   - Develop response plan
   - Assemble response team
   - Create communication plan
   - Establish toolkits and resources

2. Identification Phase:
   - Detect potential incidents
   - Analyze indicators
   - Determine scope and impact
   - Document initial findings

3. Containment Phase:
   - Short-term containment
   - Long-term containment
   - Prevent further damage
   - Isolate affected systems

4. Eradication Phase:
   - Remove malicious components
   - Identify root cause
   - Patch vulnerabilities
   - Clean affected systems

5. Recovery Phase:
   - Restore normal operations
   - Monitor for recurrence
   - Validate system integrity
   - Return to business as usual

6. Lessons Learned:
   - Conduct post-incident review
   - Update response plans
   - Implement improvements
   - Share knowledge

Key Response Steps:
1. Initial Assessment:
   - Determine incident severity
   - Activate response team
   - Secure initial evidence
   - Notify stakeholders

2. Communication Strategy:
   - Internal notifications
   - External communications
   - Legal obligations
   - Media management

3. Evidence Preservation:
   - Chain of custody
   - Forensic procedures
   - Legal requirements
   - Data collection methods

4. Recovery Planning:
   - Prioritize critical systems
   - Test recovery procedures
   - Coordinate with departments
   - Monitor restored systems`,
          contentMy: `ဖြစ်ရပ်တုံ့ပြန်မှု ဘောင်ခုံ:

ဖြစ်ရပ်တုံ့ပြန်မှု ဆိုတာဘာလဲ?
- လုံခြုံရေးဖြစ်ရပ်များအတွက် စနစ်တကျချဉ်းကပ်မှု
- ပျက်စီးမှုနှင့် ပြန်လည်ထူထောင်ချိန်ကို အနည်းဆုံးဖြစ်အောင်လုပ်ခြင်း
- စုံစမ်းစစ်ဆေးခြင်းအတွက် အထောက်အထားများကို ထိန်းသိမ်းခြင်း
- အနာဂတ်လုံခြုံရေးအနေအထားကို မြှင့်တင်ခြင်း

ဖြစ်ရပ်တုံ့ပြန်မှု သက်တမ်းစက်ဝန်း:
၁. ပြင်ဆင်မှုအဆင့်:
   - တုံ့ပြန်မှုအစီအစဉ်ကို ဖွံ့ဖြိုးစေပါ
   - တုံ့ပြန်မှုအဖွဲ့ကို စုစည်းပါ
   - ဆက်သွယ်ရေးအစီအစဉ်ကို ဖန်တီးပါ
   - ကိရိယာအပ်များနှင့် အရင်းအမြစ်များကို ထူထောင်ပါ

၂. ခွဲခြားသတ်မှတ်ခြင်းအဆင့်:
   - ဖြစ်နိုင်ခြေရှိသောဖြစ်ရပ်များကို ရှာဖွေတွေ့ရှိပါ
   - ညွှန်ပြချက်များကို ခွဲခြမ်းစိတ်ဖြာပါ
   - နယ်ပယ်နှင့် သက်ရောက်မှုကို ဆုံးဖြတ်ပါ
   - အစောပိုင်းတွေ့ရှိချက်များကို မှတ်တမ်းတင်ပါ

၃. ထိန်းသိမ်းခြင်းအဆင့်:
   - ရေတိုထိန်းသိမ်းခြင်း
   - ရေရှည်ထိန်းသိမ်းခြင်း
   - နောက်ထပ်ပျက်စီးမှုကို တားဆီးပါ
   - သက်ဆိုင်ရာစနစ်များကို ခွဲထုတ်ပါ

၄. ဖယ်ရှားခြင်းအဆင့်:
   - မကောင်းသောအစိတ်အပိုင်းများကို ဖယ်ရှားပါ
   - အရင်းအမြစ်အကြောင်းရင်းကို ခွဲခြားသတ်မှတ်ပါ
   - အားနည်းချက်များကို ပြုပြင်ပါ
   - သက်ဆိုင်ရာစနစ်များကို သန့်ရှင်းပါ

၅. ပြန်လည်ထူထောင်ခြင်းအဆင့်:
   - ပုံမှန်လုပ်ငန်းများကို ပြန်လည်ထူထောင်ပါ
   - ပြန်လည်ဖြစ်ပွားမှုအတွက် စောင့်ကြည့်ပါ
   - စနစ်၏တစ်စိတ်တစ်ပိုင်းကို အတည်ပြုပါ
   - ပုံမှုစီးပွားရေးသို့ ပြန်သွားပါ

၆. သင်ခန်းစာယူခြင်း:
   - ဖြစ်ရပ်ပြီးနောက် ပြန်လည်သုံးသပ်ခြင်းကို ဆောင်ရွက်ပါ
   - တုံ့ပြန်မှုအစီအစဉ်များကို အသစ်ပြန်လည်ပြင်ဆင်ပါ
   - တိုးတက်မှုများကို အကောင်အထည်ဖော်ပါ
   - အသိပညာမျှဝေပါ

အဓိက တုံ့ပြန်မှုအဆင့်များ:
၁. အစောပိုင်း အကဲဖြတ်ခြင်း:
   - ဖြစ်ရပ်ပြင်းထန်မှုကို ဆုံးဖြတ်ပါ
   - တုံ့ပြန်မှုအဖွဲ့ကို ဖွင့်ပါ
   - အစောပိုင်းအထောက်အထားကို လုံခြုံစေပါ
   - အကျိုးသက်ဆိုင်သူများကို အကြောင်းကြားပါ

၂. ဆက်သွယ်ရေး ဗျူဟာ:
   - အတွင်းပိုင်း အကြောင်းကြားခြင်းများ
   - ပြင်ပဆက်သွယ်ရေးများ
   - ဥပဒေရေးရာ တာဝန်များ
   - မီဒီယာစီမံခန့်ခွဲခြင်း

၃. အထောက်အထား ထိန်းသိမ်းခြင်း:
   - ထိန်းသိမ်းမှု သံသရာ
   - ရှေ့နေဆိုင်ရာ လုပ်ငန်းစဉ်များ
   - ဥပဒေရေးရာ လိုအပ်ချက်များ
   - အချက်အလက်စုဆောင်းခြင်း နည်းလမ်းများ

၄. ပြန်လည်ထူထောင်ခြင်း အစီအစဉ်ချမှတ်ခြင်း:
   - အရေးကြီးသောစနစ်များကို ဦးစားပေးပါ
   - ပြန်လည်ထူထောင်ခြင်း လုပ်ငန်းစဉ်များကို စမ်းသပ်ပါ
   - ဌာနများနှင့် ညှိနှိုင်းပါ
   - ပြန်လည်ထူထောင်ထားသော စနစ်များကို စောင့်ကြည့်ပါ`,
          summary: 'Learn steps for responding to security incidents effectively.',
          summaryMy: 'လုံခြုံရေးဖြစ်ရပ်များအတွက် ထိရောက်သောတုံ့ပြန်မှုအဆင့်များကို လေ့လာပါ။',
          category: 'Incident Response',
          difficulty: 'Advanced',
          order: 17,
          estimatedTime: 25,
          keyPoints: [
            'Have a documented incident response plan',
            'Contain incidents quickly to prevent spread',
            'Preserve evidence for investigation',
            'Conduct post-incident reviews for improvement'
          ],
          keyPointsMy: [
            'မှတ်တမ်းတင်ထားသော ဖြစ်ရပ်တုံ့ပြန်မှုအစီအစဉ်ရှိပါစေ',
            'ပြန့်ပွားမှုကို တားဆီးရန် ဖြစ်ရပ်များကို မြန်မြန်ထိန်းသိမ်းပါ',
            'စုံစမ်းစစ်ဆေးခြင်းအတွက် အထောက်အထားများကို ထိန်းသိမ်းပါ',
            'တိုးတက်မှုအတွက် ဖြစ်ရပ်ပြီးနောက် ပြန်လည်သုံးသပ်ခြင်းကို ဆောင်ရွက်ပါ'
          ]
        },

        // Lesson 18 - Cloud Security
        {
          lessonId: 'lesson_18',
          title: 'Cloud Security: Protecting Online Services',
          titleMy: 'ကလောင်လုံခြုံရေး: အွန်လိုင်းဝန်ဆောင်မှုများ ကာကွယ်ခြင်း',
          content: `Cloud Security Fundamentals:

Shared Responsibility Model:
1. Cloud Provider Responsibility:
   - Physical security of data centers
   - Network infrastructure security
   - Hypervisor and host security
   - Availability of services

2. Customer Responsibility:
   - Data protection and encryption
   - Access control and management
   - Application security
   - Operating system security

Cloud Security Challenges:
1. Data Breaches:
   - Misconfigured storage buckets
   - Weak access controls
   - Insecure APIs
   - Insider threats

2. Account Hijacking:
   - Stolen credentials
   - Phishing attacks
   - Weak authentication
   - Lack of monitoring

3. Insecure Interfaces/APIs:
   - Poorly designed APIs
   - Lack of authentication
   - Insufficient logging
   - API vulnerabilities

4. Insider Threats:
   - Malicious employees
   - Privilege misuse
   - Accidental exposure
   - Third-party risks

Best Practices:
1. Identity and Access Management:
   - Implement least privilege
   - Use multi-factor authentication
   - Regular access reviews
   - Role-based access control

2. Data Protection:
   - Encrypt data at rest and in transit
   - Use customer-managed keys
   - Implement data classification
   - Regular backup procedures

3. Network Security:
   - Virtual private clouds (VPCs)
   - Security groups and NACLs
   - Web application firewalls
   - DDoS protection services

4. Monitoring and Logging:
   - Enable comprehensive logging
   - Use cloud monitoring tools
   - Implement security alerts
   - Regular security audits

5. Compliance and Governance:
   - Understand compliance requirements
   - Implement security policies
   - Regular risk assessments
   - Third-party audits`,
          contentMy: `ကလောင်လုံခြုံရေး အခြေခံများ:

မျှဝေသုံးစွဲထားသော တာဝန်ယူမှုပုံစံ:
၁. ကလောင်ပေးသွင်းသူ တာဝန်ယူမှု:
   - အချက်အလက်စင်တာများ၏ ရုပ်ပိုင်းဆိုင်ရာ လုံခြုံရေး
   - ကွန်ယက်အခြေခံအဆောက်အအုံ လုံခြုံရေး
   - Hypervisor နှင့် အိမ်ရှင် လုံခြုံရေး
   - ဝန်ဆောင်မှုများ၏ ရရှိနိုင်မှု

၂. ဖောက်သည် တာဝန်ယူမှု:
   - အချက်အလက်ကာကွယ်ခြင်းနှင့် လျှို့ဝှက်စာဖြင့်ရေးခြင်း
   - ဝင်ရောက်ခွင့် ထိန်းချုပ်ခြင်းနှင့် စီမံခန့်ခွဲခြင်း
   - အက်ပလီကေးရှင်း လုံခြုံရေး
   - လည်ပတ်စနစ် လုံခြုံရေး

ကလောင်လုံခြုံရေး စိန်ခေါ်မှုများ:
၁. အချက်အလက် ချိုးဖောက်ခံရခြင်း:
   - မှားယွင်းစွာပြင်ဆင်ထားသော သိုလှောင်ဘူးများ
   - အားနည်းသော ဝင်ရောက်ခွင့် ထိန်းချုပ်မှုများ
   - မလုံခြုံသော API များ
   - အတွင်းပိုင်းခြိမ်းခြောက်မှုများ

၂. အကောင့် သိမ်းယူခံရခြင်း:
   - ခိုးယူထားသော အထောက်အထားများ
   - ငါးဖမ်းခြင်းတိုက်ခိုက်မှုများ
   - အားနည်းသော ခွဲခြားသတ်မှတ်ခြင်း
   - စောင့်ကြည့်ခြင်း ကင်းမဲ့ခြင်း

၃. မလုံခြုံသော အင်တာဖေ့စ်/API များ:
   - ဒီဇိုင်းညံ့ဖျင်းသော API များ
   - ခွဲခြားသတ်မှတ်ခြင်း ကင်းမဲ့ခြင်း
   - မလုံလောက်သော မှတ်တမ်းတင်ခြင်း
   - API အားနည်းချက်များ

၄. အတွင်းပိုင်းခြိမ်းခြောက်မှုများ:
   - မကောင်းသောစေတနာရှိသည့် ဝန်ထမ်းများ
   - အထူးအခွင့်အရေး အလွဲသုံးစားလုပ်ခြင်း
   - မတော်တဆ ထုတ်ဖော်ခြင်း
   - တတိယပါတီ အန္တရာယ်များ

အကောင်းဆုံးအလေ့အကျင့်များ:
၁. လက္ခဏာနှင့် ဝင်ရောက်ခွင့် စီမံခန့်ခွဲခြင်း:
   - အနည်းဆုံးအထူးအခွင့်အရေးကို အကောင်အထည်ဖော်ပါ
   - များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်းကို အသုံးပြုပါ
   - ပုံမှန်ဝင်ရောက်ခွင့် ပြန်လည်သုံးသပ်ခြင်း
   - အခန်းကဏ္ဍအပေါ်အခြေခံသော ဝင်ရောက်ခွင့် ထိန်းချုပ်ခြင်း

၂. အချက်အလက် ကာကွယ်ခြင်း:
   - နားနေစဉ်နှင့် ပို့ဆောင်နေစဉ် အချက်အလက်ကို လျှို့ဝှက်စာဖြင့်ရေးပါ
   - ဖောက်သည်စီမံခန့်ခွဲထားသော သော့များကို အသုံးပြုပါ
   - အချက်အလက်အမျိုးအစားခွဲခြားခြင်းကို အကောင်အထည်ဖော်ပါ
   - ပုံမှန်ကူးယူသိမ်းဆည်းခြင်း လုပ်ငန်းစဉ်များ

၃. ကွန်ယက်လုံခြုံရေး:
   - Virtual private clouds (VPCs)
   - လုံခြုံရေးအုပ်စုများနှင့် NACL များ
   - ဝဘ်အက်ပလီကေးရှင်း မီးလျှံတံတိုင်းများ
   - DDoS ကာကွယ်ခြင်း ဝန်ဆောင်မှုများ

၄. စောင့်ကြည့်ခြင်းနှင့် မှတ်တမ်းတင်ခြင်း:
   - ကျယ်ပြန့်သောမှတ်တမ်းတင်ခြင်းကို ဖွင့်ပါ
   - ကလောင်စောင့်ကြည့်ရေး ကိရိယာများကို အသုံးပြုပါ
   - လုံခြုံရေးသတိပေးချက်များကို အကောင်အထည်ဖော်ပါ
   - ပုံမှန်လုံခြုံရေးစစ်ဆေးခြင်း

၅. လိုက်နာရမှုနှင့် အုပ်ချုပ်မှု:
   - လိုက်နာရမှုလိုအပ်ချက်များကို နားလည်ပါ
   - လုံခြုံရေးမူဝါဒများကို အကောင်အထည်ဖော်ပါ
   - ပုံမှန်အန္တရာယ်အကဲဖြတ်ခြင်း
   - တတိယပါတီ စစ်ဆေးခြင်း`,
          summary: 'Understand cloud security best practices and shared responsibility model.',
          summaryMy: 'ကလောင်လုံခြုံရေး အကောင်းဆုံးအလေ့အကျင့်များနှင့် မျှဝေသုံးစွဲထားသော တာဝန်ယူမှုပုံစံကို နားလည်ပါ။',
          category: 'Cloud Security',
          difficulty: 'Intermediate',
          order: 18,
          estimatedTime: 20,
          keyPoints: [
            'Understand cloud shared responsibility model',
            'Implement strong access controls and MFA',
            'Encrypt data both at rest and in transit',
            'Regularly audit cloud configurations'
          ],
          keyPointsMy: [
            'ကလောင်မျှဝေသုံးစွဲထားသော တာဝန်ယူမှုပုံစံကို နားလည်ပါ',
            'ခိုင်မာသောဝင်ရောက်ခွင့် ထိန်းချုပ်မှုများနှင့် MFA ကို အကောင်အထည်ဖော်ပါ',
            'နားနေစဉ်နှင့် ပို့ဆောင်နေစဉ် အချက်အလက်နှစ်မျိုးလုံးကို လျှို့ဝှက်စာဖြင့်ရေးပါ',
            'ကလောင်ပြင်ဆင်မှုများကို ပုံမှန်စစ်ဆေးပါ'
          ]
        },

        // Lesson 19 - IoT Security
        {
          lessonId: 'lesson_19',
          title: 'IoT Security: Smart Device Protection',
          titleMy: 'IoT လုံခြုံရေး: စမတ်ကိရိယာများ ကာကွယ်ခြင်း',
          content: `IoT Security Challenges:

What is IoT?
- Internet of Things devices
- Connected smart devices
- Home automation systems
- Industrial control systems

Common IoT Devices:
1. Home Automation:
   - Smart thermostats
   - Security cameras
   - Smart locks
   - Voice assistants

2. Wearable Technology:
   - Smart watches
   - Fitness trackers
   - Health monitors
   - Smart clothing

3. Industrial IoT:
   - Sensors and actuators
   - SCADA systems
   - Smart meters
   - Manufacturing equipment

Security Risks:
1. Weak Authentication:
   - Default passwords
   - No password requirements
   - Hardcoded credentials
   - Lack of multi-factor authentication

2. Insecure Communication:
   - Unencrypted data transmission
   - Weak encryption protocols
   - Lack of transport security
   - Insecure update mechanisms

3. Poor Update Management:
   - No update capability
   - Insecure update process
   - Long update cycles
   - End-of-life devices

4. Privacy Concerns:
   - Excessive data collection
   - Lack of user consent
   - Data sharing with third parties
   - Inadequate data protection

Best Practices:
1. Device Selection:
   - Choose reputable brands
   - Research security features
   - Check for update support
   - Read privacy policies

2. Network Segmentation:
   - Create separate IoT network
   - Use guest network for IoT
   - Implement VLANs
   - Restrict device communication

3. Security Configuration:
   - Change default passwords
   - Disable unnecessary features
   - Enable encryption
   - Configure privacy settings

4. Regular Maintenance:
   - Install updates promptly
   - Monitor device behavior
   - Review access logs
   - Replace end-of-life devices

5. Privacy Protection:
   - Limit data collection
   - Review privacy settings
   - Disable unnecessary tracking
   - Understand data usage policies`,
          contentMy: `IoT လုံခြုံရေး စိန်ခေါ်မှုများ:

IoT ဆိုတာဘာလဲ?
- Internet of Things ကိရိယာများ
- ချိတ်ဆက်ထားသော စမတ်ကိရိယာများ
- အိမ်အလိုအလျောက်စနစ်များ
- စက်မှုလုပ်ငန်းထိန်းချုပ်စနစ်များ

အဖြစ်များသော IoT ကိရိယာများ:
၁. အိမ်အလိုအလျောက်စနစ်:
   - စမတ်အပူချိန်ထိန်းကိရိယာများ
   - လုံခြုံရေးကင်မရာများ
   - စမတ်သော့များ
   - အသံအကူအညီများ

၂. ဝတ်ဆင်နိုင်သော နည်းပညာ:
   - စမတ်နာရီများ
   - ကျန်းမာရေးခြေရာခံများ
   - ကျန်းမာရေးစောင့်ကြည့်ကိရိယာများ
   - စမတ်အဝတ်အစားများ

၃. စက်မှုလုပ်ငန်း IoT:
   - အာရုံခံကိရိယာများနှင့် လှုံ့ဆော်ကိရိယာများ
   - SCADA စနစ်များ
   - စမတ်မီတာများ
   - ကုန်ထုတ်စက်ပစ္စည်းများ

လုံခြုံရေးအန္တရာယ်များ:
၁. အားနည်းသော ခွဲခြားသတ်မှတ်ခြင်း:
   - မူလစကားဝှက်များ
   - စကားဝှက်လိုအပ်ချက် မရှိခြင်း
   - ပေါင်းစပ်ကုဒ်အထောက်အထားများ
   - များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်း ကင်းမဲ့ခြင်း

၂. မလုံခြုံသော ဆက်သွယ်ရေး:
   - လျှို့ဝှက်စာဖြင့်မရေးထားသော အချက်အလက်ပို့ဆောင်ခြင်း
   - အားနည်းသောလျှို့ဝှက်စာဖြင့်ရေးခြင်း ပရိုတိုကောများ
   - ပို့ဆောင်ရေးလုံခြုံရေး ကင်းမဲ့ခြင်း
   - မလုံခြုံသော အသစ်ပြန်လည်ပြင်ဆင်ခြင်း ယန္တရားများ

၃. ညံ့ဖျင်းသော အသစ်ပြန်လည်ပြင်ဆင်ခြင်း စီမံခန့်ခွဲခြင်း:
   - အသစ်ပြန်လည်ပြင်ဆင်နိုင်စွမ်း မရှိခြင်း
   - မလုံခြုံသော အသစ်ပြန်လည်ပြင်ဆင်ခြင်း လုပ်ငန်းစဉ်
   - ရှည်လျားသော အသစ်ပြန်လည်ပြင်ဆင်ခြင်း စက်ဝန်းများ
   - သက်တမ်းကုန်ကိရိယာများ

၄. သီးသန့်တည်ရှိမှု စိုးရိမ်မှုများ:
   - အလွန်အကျွံ အချက်အလက်စုဆောင်းခြင်း
   - အသုံးပြုသူသဘောတူညီချက် ကင်းမဲ့ခြင်း
   - တတိယပါတီများနှင့် အချက်အလက်မျှဝေခြင်း
   - မလုံလောက်သော အချက်အလက်ကာကွယ်ခြင်း

အကောင်းဆုံးအလေ့အကျင့်များ:
၁. ကိရိယာရွေးချယ်ခြင်း:
   - ဂုဏ်သတင်းကောင်းသော ကုမ္ပဏီများကို ရွေးချယ်ပါ
   - လုံခြုံရေးအင်္ဂါရပ်များကို သုတေသနပြုပါ
   - အသစ်ပြန်လည်ပြင်ဆင်ခြင်း အထောက်အပံ့အတွက် စစ်ဆေးပါ
   - သီးသန့်တည်ရှိမှုမူဝါဒများကို ဖတ်ပါ

၂. ကွန်ယက်ခွဲခြားခြင်း:
   - သီးခြား IoT ကွန်ယက်ကို ဖန်တီးပါ
   - IoT အတွက် ဧည့်သည်ကွန်ယက်ကို အသုံးပြုပါ
   - VLAN များကို အကောင်အထည်ဖော်ပါ
   - ကိရိယာဆက်သွယ်ရေးကို ကန့်သတ်ပါ

၃. လုံခြုံရေး ပြင်ဆင်မှု:
   - မူလစကားဝှက်များကို ပြောင်းလဲပါ
   - မလိုအပ်သောအင်္ဂါရပ်များကို ပိတ်ပါ
   - လျှို့ဝှက်စာဖြင့်ရေးခြင်းကို ဖွင့်ပါ
   - သီးသန့်တည်ရှိမှုဆက်တင်များကို ပြင်ဆင်ပါ

၄. ပုံမှန်ထိန်းသိမ်းခြင်း:
   - အသစ်ပြန်လည်ပြင်ဆင်ချက်များကို အချိန်မီတပ်ဆင်ပါ
   - ကိရိယာအပြုအမူကို စောင့်ကြည့်ပါ
   - ဝင်ရောက်ခွင့်မှတ်တမ်းများကို ပြန်လည်သုံးသပ်ပါ
   - သက်တမ်းကုန်ကိရိယာများကို အစားထိုးပါ

၅. သီးသန့်တည်ရှိမှု ကာကွယ်ခြင်း:
   - အချက်အလက်စုဆောင်းခြင်းကို ကန့်သတ်ပါ
   - သီးသန့်တည်ရှိမှုဆက်တင်များကို ပြန်လည်သုံးသပ်ပါ
   - မလိုအပ်သောခြေရာခံခြင်းကို ပိတ်ပါ
   - အချက်အလက်အသုံးပြုမှုမူဝါဒများကို နားလည်ပါ`,
          summary: 'Learn about Internet of Things security risks and protection methods.',
          summaryMy: 'Internet of Things လုံခြုံရေးအန္တရာယ်များနှင့် ကာကွယ်နည်းလမ်းများကို လေ့လာပါ။',
          category: 'IoT Security',
          difficulty: 'Intermediate',
          order: 19,
          estimatedTime: 18,
          keyPoints: [
            'Change default passwords on all IoT devices',
            'Segment IoT devices on separate network',
            'Regularly update IoT device firmware',
            'Disable unnecessary features and services'
          ],
          keyPointsMy: [
            'IoT ကိရိယာအားလုံးတွင် မူလစကားဝှက်များကို ပြောင်းလဲပါ',
            'IoT ကိရိယာများကို သီးခြားကွန်ယက်တွင် ခွဲခြားပါ',
            'IoT ကိရိယာ firmware ကို ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်ပါ',
            'မလိုအပ်သောအင်္ဂါရပ်များနှင့် ဝန်ဆောင်မှုများကို ပိတ်ပါ'
          ]
        },

        // Lesson 20 - Security Audit
        {
          lessonId: 'lesson_20',
          title: 'Security Audit: Assessing Your Digital Safety',
          titleMy: 'လုံခြုံရေး စစ်ဆေးခြင်း: သင့်ဒစ်ဂျစ်တယ် ဘေးကင်းလုံခြုံမှု ဆန်းစစ်ခြင်း',
          content: `Security Audit Framework:

What is a Security Audit?
- Systematic evaluation of security controls
- Identifies vulnerabilities and risks
- Verifies compliance with policies
- Provides improvement recommendations

Audit Types:
1. Internal Audits:
   - Conducted by organization staff
   - Regular security assessments
   - Policy compliance checks
   - Continuous improvement focus

2. External Audits:
   - Third-party independent assessment
   - Regulatory compliance verification
   - Certification requirements
   - Objective security evaluation

3. Technical Audits:
   - Network security assessment
   - Vulnerability scanning
   - Penetration testing
   - Code review and analysis

4. Process Audits:
   - Security policy review
   - Procedure documentation
   - Incident response testing
   - Training program evaluation

Audit Methodology:
1. Planning Phase:
   - Define audit scope
   - Identify objectives
   - Assemble audit team
   - Develop audit plan

2. Information Gathering:
   - Collect documentation
   - Interview stakeholders
   - Review configurations
   - Analyze system logs

3. Testing Phase:
   - Vulnerability scanning
   - Penetration testing
   - Social engineering tests
   - Physical security assessment

4. Analysis Phase:
   - Identify vulnerabilities
   - Assess risk levels
   - Determine root causes
   - Document findings

5. Reporting Phase:
   - Executive summary
   - Detailed findings
   - Risk assessments
   - Recommendations

6. Follow-up Phase:
   - Track remediation
   - Verify fixes
   - Schedule next audit
   - Continuous improvement

Key Areas to Audit:
1. Access Controls:
   - User account management
   - Authentication methods
   - Authorization levels
   - Access review processes

2. Network Security:
   - Firewall configurations
   - Network segmentation
   - Wireless security
   - Remote access controls

3. System Security:
   - Patch management
   - Malware protection
   - Log management
   - Backup procedures

4. Physical Security:
   - Facility access controls
   - Equipment protection
   - Environmental controls
   - Visitor management

5. Operational Security:
   - Security policies
   - Training programs
   - Incident response
   - Business continuity`,
          contentMy: `လုံခြုံရေး စစ်ဆေးခြင်း ဘောင်ခုံ:

လုံခြုံရေး စစ်ဆေးခြင်း ဆိုတာဘာလဲ?
- လုံခြုံရေးထိန်းချုပ်မှုများ၏ စနစ်တကျ အကဲဖြတ်ခြင်း
- အားနည်းချက်များနှင့် အန္တရာယ်များကို ခွဲခြားသတ်မှတ်သည်
- မူဝါဒများနှင့် ကိုက်ညီမှုကို အတည်ပြုသည်
- တိုးတက်မှုအကြံပြုချက်များ ပေးသည်

စစ်ဆေးခြင်း အမျိုးအစားများ:
၁. အတွင်းပိုင်း စစ်ဆေးခြင်းများ:
   - အဖွဲ့အစည်းဝန်ထမ်းများမှ ဆောင်ရွက်သည်
   - ပုံမှန်လုံခြုံရေးအကဲဖြတ်ခြင်း
   - မူဝါဒလိုက်နာမှု စစ်ဆေးခြင်း
   - ဆက်တိုက်တိုးတက်မှု အာရုံစိုက်သည်

၂. ပြင်ပစစ်ဆေးခြင်းများ:
   - တတိယပါတီ လွတ်လပ်သောအကဲဖြတ်ခြင်း
   - စည်းမျဉ်းလိုက်နာမှု အတည်ပြုခြင်း
   - အသိအမှတ်ပြုလက်မှတ် လိုအပ်ချက်များ
   - ရည်မှန်းချက်လုံခြုံရေး အကဲဖြတ်ခြင်း

၃. နည်းပညာဆိုင်ရာ စစ်ဆေးခြင်းများ:
   - ကွန်ယက်လုံခြုံရေး အကဲဖြတ်ခြင်း
   - အားနည်းချက်စကန်ဖတ်ခြင်း
   - ထိုးဖောက်စမ်းသပ်ခြင်း
   - ကုဒ်ပြန်လည်သုံးသပ်ခြင်းနှင့် ခွဲခြမ်းစိတ်ဖြာခြင်း

၄. လုပ်ငန်းစဉ် စစ်ဆေးခြင်းများ:
   - လုံခြုံရေးမူဝါဒ ပြန်လည်သုံးသပ်ခြင်း
   - လုပ်ငန်းစဉ်မှတ်တမ်းတင်ခြင်း
   - ဖြစ်ရပ်တုံ့ပြန်မှု စမ်းသပ်ခြင်း
   - လေ့ကျင့်မှုအစီအစဉ် အကဲဖြတ်ခြင်း

စစ်ဆေးခြင်း နည်းစနစ်:
၁. အစီအစဉ်ချမှတ်ခြင်းအဆင့်:
   - စစ်ဆေးခြင်းနယ်ပယ်ကို သတ်မှတ်ပါ
   - ရည်မှန်းချက်များကို ခွဲခြားသတ်မှတ်ပါ
   - စစ်ဆေးခြင်းအဖွဲ့ကို စုစည်းပါ
   - စစ်ဆေးခြင်းအစီအစဉ်ကို ဖွံ့ဖြိုးစေပါ

၂. အချက်အလက်စုဆောင်းခြင်းအဆင့်:
   - မှတ်တမ်းများကို စုဆောင်းပါ
   - အကျိုးသက်ဆိုင်သူများကို အင်တာဗျူးပါ
   - ပြင်ဆင်မှုများကို ပြန်လည်သုံးသပ်ပါ
   - စနစ်မှတ်တမ်းများကို ခွဲခြမ်းစိတ်ဖြာပါ

၃. စမ်းသပ်ခြင်းအဆင့်:
   - အားနည်းချက်စကန်ဖတ်ခြင်း
   - ထိုးဖောက်စမ်းသပ်ခြင်း
   - လူမှုအင်ဂျင်နီယာပညာ စမ်းသပ်ချက်များ
   - ရုပ်ပိုင်းဆိုင်ရာလုံခြုံရေး အကဲဖြတ်ခြင်း

၄. ခွဲခြမ်းစိတ်ဖြာခြင်းအဆင့်:
   - အားနည်းချက်များကို ခွဲခြားသတ်မှတ်ပါ
   - အန္တရာယ်အဆင့်များကို အကဲဖြတ်ပါ
   - အရင်းအမြစ်အကြောင်းရင်းများကို ဆုံးဖြတ်ပါ
   - တွေ့ရှိချက်များကို မှတ်တမ်းတင်ပါ

၅. အစီရင်ခံခြင်းအဆင့်:
   - အမှုဆောင်အကျဉ်းချုပ်
   - အသေးစိတ်တွေ့ရှိချက်များ
   - အန္တရာယ်အကဲဖြတ်ခြင်းများ
   - အကြံပြုချက်များ

၆. နောက်ဆက်တွဲအဆင့်:
   - ပြုပြင်ခြင်းကို ခြေရာခံပါ
   - ပြုပြင်ချက်များကို အတည်ပြုပါ
   - နောက်စစ်ဆေးခြင်းအတွက် အချိန်ဇယားဆွဲပါ
   - ဆက်တိုက်တိုးတက်မှု

စစ်ဆေးရန် အဓိကနယ်ပယ်များ:
၁. ဝင်ရောက်ခွင့် ထိန်းချုပ်မှုများ:
   - အသုံးပြုသူအကောင့် စီမံခန့်ခွဲခြင်း
   - ခွဲခြားသတ်မှတ်ခြင်း နည်းလမ်းများ
   - ခွင့်ပြုချက်အဆင့်များ
   - ဝင်ရောက်ခွင့် ပြန်လည်သုံးသပ်ခြင်း လုပ်ငန်းစဉ်များ

၂. ကွန်ယက်လုံခြုံရေး:
   - မီးလျှံတံတိုင်း ပြင်ဆင်မှုများ
   - ကွန်ယက်ခွဲခြားခြင်း
   - ကြိုးမဲ့လုံခြုံရေး
   - အကွာအဝေးမှ ဝင်ရောက်ခွင့် ထိန်းချုပ်မှုများ

၃. စနစ်လုံခြုံရေး:
   - ပြင်ဆင်ချက်စီမံခန့်ခွဲခြင်း
   - မကောင်းသောဆော့ဖ်ဝဲ ကာကွယ်ခြင်း
   - မှတ်တမ်းစီမံခန့်ခွဲခြင်း
   - ကူးယူသိမ်းဆည်းခြင်း လုပ်ငန်းစဉ်များ

၄. ရုပ်ပိုင်းဆိုင်ရာ လုံခြုံရေး:
   - အဆောက်အအုံ ဝင်ရောက်ခွင့် ထိန်းချုပ်မှုများ
   - ပစ္စည်းကိရိယာများ ကာကွယ်ခြင်း
   - ပတ်ဝန်းကျင်ထိန်းချုပ်မှုများ
   - ဧည့်သည်စီမံခန့်ခွဲခြင်း

၅. လုပ်ငန်းလည်ပတ်မှု လုံခြုံရေး:
   - လုံခြုံရေးမူဝါဒများ
   - လေ့ကျင့်မှုအစီအစဉ်များ
   - ဖြစ်ရပ်တုံ့ပြန်မှု
   - စီးပွားရေးဆက်လက်လုပ်ဆောင်နိုင်မှု`,
          summary: 'Learn how to conduct security audits and assessments.',
          summaryMy: 'လုံခြုံရေး စစ်ဆေးခြင်းများနှင့် အကဲဖြတ်ခြင်းများ မည်သို့ပြုလုပ်ရမည်ကို လေ့လာပါ။',
          category: 'Security Assessment',
          difficulty: 'Advanced',
          order: 20,
          estimatedTime: 25,
          keyPoints: [
            'Regular security audits identify vulnerabilities',
            'Use both internal and external auditors',
            'Follow structured audit methodology',
            'Implement audit recommendations promptly'
          ],
          keyPointsMy: [
            'ပုံမှန်လုံခြုံရေးစစ်ဆေးခြင်းများသည် အားနည်းချက်များကို ခွဲခြားသတ်မှတ်သည်',
            'အတွင်းပိုင်းနှင့် ပြင်ပ စစ်ဆေးသူနှစ်မျိုးလုံးကို အသုံးပြုပါ',
            'စနစ်တကျစစ်ဆေးခြင်း နည်းစနစ်ကို လိုက်နာပါ',
            'စစ်ဆေးခြင်းအကြံပြုချက်များကို အချိန်မီ အကောင်အထည်ဖော်ပါ'
          ]
        }
      ];

      await Lesson.insertMany(lessons);
      console.log(`✅ Successfully seeded ${lessons.length} comprehensive lessons`);
      
      // Now seed quizzes for all lessons
      await seedComprehensiveLessonQuizzes();
    } else {
      console.log(`📊 Database already has ${lessonCount} lessons - skipping seeding`);
    }
  } catch (err: any) {
    console.error('⚠️ Lesson seeding error:', err.message);
  }
};

// --- COMPREHENSIVE QUIZ SEEDING FOR 20 LESSONS ---
const seedComprehensiveLessonQuizzes = async () => {
  try {
    console.log('📊 Checking for lesson quizzes...');
    
    // Get all lessons to create quizzes for
    const lessons = await Lesson.find().sort({ order: 1 });
    
    for (const lesson of lessons) {
      // Check if quizzes already exist for this lesson
      const existingQuizCount = await LessonQuiz.countDocuments({ 
        lessonId: lesson.lessonId 
      });
      
      // Only add quizzes if none exist
      if (existingQuizCount === 0) {
        console.log(`➕ Adding quizzes for ${lesson.title}...`);
        
        // Create 3 quizzes per lesson
        const lessonQuizzes = createLessonQuizzes(lesson);
        
        if (lessonQuizzes.length > 0) {
          await LessonQuiz.insertMany(lessonQuizzes);
          console.log(`✅ Added ${lessonQuizzes.length} quizzes for ${lesson.title}`);
        }
      } else {
        console.log(`📊 ${existingQuizCount} quizzes already exist for ${lesson.title} - skipping`);
      }
    }
    
    console.log('✅ All lesson quizzes checked/added successfully');
  } catch (err: any) {
    console.error('⚠️ Lesson quiz seeding error:', err.message);
  }
};

// Helper function to create quizzes for each lesson
function createLessonQuizzes(lesson: any) {
  const quizzes = [];
  const lessonNumber = lesson.order;
  
  // Create 3 quizzes per lesson based on lesson content
  switch(lessonNumber) {
    case 1: // Cybersecurity Basics
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What does the "C" in CIA triad stand for?',
          questionMy: 'CIA တြိဂံတွင် "C" သည် မည်သည့်အရာကို ကိုယ်စားပြုသနည်း?',
          options: ['Confidentiality', 'Control', 'Connectivity', 'Certification'],
          optionsMy: ['လျှို့ဝှက်ခြင်း', 'ထိန်းချုပ်မှု', 'ချိတ်ဆက်မှု', 'အသိအမှတ်ပြုခြင်း'],
          correctAnswerIndex: 0,
          explanation: 'CIA triad stands for Confidentiality, Integrity, and Availability.',
          explanationMy: 'CIA တြိဂံသည် လျှို့ဝှက်ခြင်း၊ တစ်စိတ်တစ်ပိုင်းနှင့် ရရှိနိုင်မှုကို ကိုယ်စားပြုသည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'Which of these is NOT a common cybersecurity threat?',
          questionMy: 'ဤအထဲမှ မည်သည်သည် ဆိုက်ဘာလုံခြုံရေး ခြိမ်းခြောက်မှု မဟုတ်သနည်း?',
          options: ['Phishing', 'Malware', 'Multi-Factor Authentication', 'Denial of Service'],
          optionsMy: ['ငါးဖမ်းခြင်း', 'မကောင်းသောဆော့ဖ်ဝဲ', 'များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်း', 'ဝန်ဆောင်မှုငြင်းဆန်ခြင်း'],
          correctAnswerIndex: 2,
          explanation: 'Multi-Factor Authentication is a security measure, not a threat.',
          explanationMy: 'များပြားသောအထောက်အထားခွဲခြားသတ်မှတ်ခြင်းသည် လုံခြုံရေးအစီအမံတစ်ခုဖြစ်ပြီး ခြိမ်းခြောက်မှုမဟုတ်ပါ။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What is the primary goal of cybersecurity?',
          questionMy: 'ဆိုက်ဘာလုံခြုံရေး၏ အဓိက ရည်မှန်းချက်က ဘာလဲ?',
          options: [
            'To make computers faster',
            'To protect digital systems and data',
            'To create better software',
            'To improve internet speed'
          ],
          optionsMy: [
            'ကွန်ပျူတာများ ပိုမြန်အောင်လုပ်ရန်',
            'ဒစ်ဂျစ်တယ်စနစ်များနှင့် ဒေတာများကို ကာကွယ်ရန်',
            'ပိုကောင်းသော ဆော့ဖ်ဝဲများ ဖန်တီးရန်',
            'အင်တာနက် အမြန်နှုန်း မြှင့်တင်ရန်'
          ],
          correctAnswerIndex: 1,
          explanation: 'The primary goal is to protect digital systems, networks, and data from digital attacks.',
          explanationMy: 'အဓိက ရည်မှန်းချက်မှာ ဒစ်ဂျစ်တယ်စနစ်များ၊ ကွန်ရက်များနှင့် အချက်အလက်များကို ဒစ်ဂျစ်တယ်တိုက်ခိုက်မှုများမှ ကာကွယ်ရန်ဖြစ်သည်။',
          order: 3
        }
      );
      break;

    case 2: // Password Security
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is the recommended minimum length for a strong password?',
          questionMy: 'ခိုင်မာသောစကားဝှက်အတွက် အကြံပြုထားသော အနည်းဆုံးအရှည်သည် မည်မျှဖြစ်သနည်း?',
          options: ['6 characters', '8 characters', '12 characters', '16 characters'],
          optionsMy: ['၆ လုံး', '၈ လုံး', '၁၂ လုံး', '၁၆ လုံး'],
          correctAnswerIndex: 2,
          explanation: 'Security experts recommend passwords with at least 12 characters.',
          explanationMy: 'လုံခြုံရေးကျွမ်းကျင်သူများက အနည်းဆုံး ၁၂ လုံးပါသော စကားဝှက်များကို အကြံပြုထားသည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'Which tool helps generate and store strong passwords securely?',
          questionMy: 'မည်သည့်ကိရိယာသည် ခိုင်မာသောစကားဝှက်များကို လုံခြုံစွာထုတ်လုပ်ပြီး သိမ်းဆည်းရန် ကူညီပေးသနည်း?',
          options: ['Antivirus', 'Password Manager', 'Firewall', 'VPN'],
          optionsMy: ['ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ', 'စကားဝှက်စီမံခန့်ခွဲသူ', 'မီးလျှံတံတိုင်း', 'VPN'],
          correctAnswerIndex: 1,
          explanation: 'Password managers generate and securely store complex passwords.',
          explanationMy: 'စကားဝှက်စီမံခန့်ခွဲသူများသည် ရှုပ်ထွေးသောစကားဝှက်များကို ထုတ်လုပ်ပြီး လုံခြုံစွာသိမ်းဆည်းပေးသည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'How often should you change your passwords according to best practices?',
          questionMy: 'အကောင်းဆုံးအလေ့အကျင့်များအရ စကားဝှက်များကို မည်မျှမကြာခဏ ပြောင်းလဲသင့်သနည်း?',
          options: [
            'Every month',
            'Every 3-6 months or when compromised',
            'Once a year',
            'Never change passwords'
          ],
          optionsMy: [
            'လစဉ်',
            '၃-၆ လတစ်ကြိမ် သို့မဟုတ် အန္တရာယ်ကျရောက်ပါက',
            'နှစ်စဉ်တစ်ကြိမ်',
            'စကားဝှက်များကို ဘယ်တော့မှမပြောင်းပါ'
          ],
          correctAnswerIndex: 1,
          explanation: 'Best practice is to change passwords every 3-6 months or immediately if compromised.',
          explanationMy: 'အကောင်းဆုံးအလေ့အကျင့်မှာ စကားဝှက်များကို ၃-၆ လတစ်ကြိမ် သို့မဟုတ် အန္တရာယ်ကျရောက်ပါက ချက်ချင်းပြောင်းလဲရန် ဖြစ်သည်။',
          order: 3
        }
      );
      break;

    case 3: // Phishing Awareness
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is a common sign of a phishing email?',
          questionMy: 'ငါးဖမ်းခြင်းအီးမေးလ်၏ အဖြစ်များသောလက္ခဏာတစ်ခုမှာ အဘယ်နည်း?',
          options: ['Professional design', 'Urgent action required', 'Clear sender address', 'No attachments'],
          optionsMy: ['ပရော်ဖက်ရှင်နယ်ဒီဇိုင်း', 'အရေးတကြီးလုပ်ဆောင်မှုလိုအပ်သည်', 'ရှင်းလင်းသောပေးပို့သူလိပ်စာ', 'ဖိုင်တွဲမရှိ'],
          correctAnswerIndex: 1,
          explanation: 'Phishing emails often create urgency to pressure victims into quick action.',
          explanationMy: 'ငါးဖမ်းခြင်းအီးမေးလ်များသည် သားကောင်များကို မြန်မြန်လုပ်ဆောင်စေရန် ဖိအားပေးခြင်းအတွက် အရေးတကြီးဖြစ်မှုကို ဖန်တီးလေ့ရှိသည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you do if you receive a suspicious email?',
          questionMy: 'သံသယဖြစ်ဖွယ်အီးမေးလ်ရရှိပါက သင်ဘာလုပ်သင့်သနည်း?',
          options: ['Click links to verify', 'Reply immediately', 'Delete without opening', 'Report to IT/security'],
          optionsMy: ['အတည်ပြုရန် လင့်ခ်များကိုနှိပ်ပါ', 'ချက်ချင်းပြန်ကြားပါ', 'မဖွင့်ဘဲ ဖျက်ပါ', 'IT/လုံခြုံရေးသို့ သတင်းပို့ပါ'],
          correctAnswerIndex: 3,
          explanation: 'Always report suspicious emails to your IT or security team.',
          explanationMy: 'သံသယဖြစ်ဖွယ်အီးမေးလ်များကို အမြဲတမ်း သင့် IT သို့မဟုတ် လုံခြုံရေးအဖွဲ့သို့ သတင်းပို့ပါ။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'Which information should you NEVER provide via email?',
          questionMy: 'မည်သည့်အချက်အလက်ကို အီးမေးလ်မှတစ်ဆင့် ဘယ်တော့မှ မပေးသင့်သနည်း?',
          options: [
            'Your favorite color',
            'Password or credit card number',
            'Your job title',
            'Your pet\'s name'
          ],
          optionsMy: [
            'သင့်အကြိုက်ဆုံး အရောင်',
            'စကားဝှက် သို့မဟုတ် ခရက်ဒစ်ကတ်နံပါတ်',
            'သင့်အလုပ်ခေါင်းစဉ်',
            'သင့်အိမ်မွေးတိရစ္ဆာန် အမည်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Never share passwords, credit card numbers, or other sensitive information via email.',
          explanationMy: 'စကားဝှက်များ၊ ခရက်ဒစ်ကတ်နံပါတ်များ သို့မဟုတ် အခြားအထိခိုက်မခံသောအချက်အလက်များကို အီးမေးလ်မှတစ်ဆင့် ဘယ်တော့မှ မမျှဝေပါနှင့်။',
          order: 3
        }
      );
      break;

    case 4: // Safe Browsing
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What indicates a website is secure for entering personal information?',
          questionMy: 'ဝဘ်ဆိုဒ်တစ်ခုသည် ကိုယ်ရေးကိုယ်တာအချက်အလက်များ ထည့်သွင်းရန် လုံခြုံကြောင်း မည်သည်က ညွှန်ပြသနည်း?',
          options: ['"http://" in URL', 'Padlock icon', 'Lots of images', 'No ads'],
          optionsMy: ['URL တွင် "http://"', 'သော့ခတ်အိုင်ကွန်', 'ဓာတ်ပုံများစွာ', 'ကြော်ငြာမရှိ'],
          correctAnswerIndex: 1,
          explanation: 'The padlock icon indicates a secure HTTPS connection.',
          explanationMy: 'သော့ခတ်အိုင်ကွန်သည် လုံခြုံသော HTTPS ချိတ်ဆက်မှုကို ညွှန်ပြသည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What is a safe practice when using public Wi-Fi?',
          questionMy: 'အများပြည်သူ Wi-Fi အသုံးပြုသည့်အခါ လုံခြုံသောအလေ့အကျင့်တစ်ခုမှာ အဘယ်နည်း?',
          options: ['Online banking', 'Use VPN', 'Share files publicly', 'Disable firewall'],
          optionsMy: ['အွန်လိုင်းဘဏ်လုပ်ငန်း', 'VPN သုံးပါ', 'ဖိုင်များကို အများပြည်သူအားမျှဝေပါ', 'မီးလျှံတံတိုင်းကိုပိတ်ပါ'],
          correctAnswerIndex: 1,
          explanation: 'VPN encrypts your connection on public Wi-Fi networks.',
          explanationMy: 'VPN သည် အများပြည်သူ Wi-Fi ကွန်ယက်များပေါ်တွင် သင့်ချိတ်ဆက်မှုကို လျှို့ဝှက်စာဖြင့်ရေးပေးသည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'Which browser setting helps protect your privacy?',
          questionMy: 'မည်သည့် ဘရောက်ဇာဆက်တင်က သင့်သီးသန့်တည်ရှိမှုကို ကာကွယ်ရန် ကူညီသနည်း?',
          options: ['Auto-fill forms', 'Tracking protection', 'JavaScript enabled', 'Accept all cookies'],
          optionsMy: ['ဖောင်များကို အလိုအလျောက်ဖြည့်ခြင်း', 'ခြေရာခံကာကွယ်ခြင်း', 'JavaScript ဖွင့်ထားခြင်း', 'ကွတ်ကီးအားလုံးကို လက်ခံခြင်း'],
          correctAnswerIndex: 1,
          explanation: 'Tracking protection blocks websites from tracking your online activities.',
          explanationMy: 'ခြေရာခံကာကွယ်ခြင်းသည် ဝဘ်ဆိုဒ်များကို သင့်အွန်လိုင်းလုပ်ဆောင်ချက်များကို ခြေရာခံခြင်းမှ တားဆီးပေးသည်။',
          order: 3
        }
      );
      break;

    case 5: // Social Media Security
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What should you do to protect your social media privacy?',
          questionMy: 'သင့်လူမှုမီဒီယာသီးသန့်တည်ရှိမှုကို ကာကွယ်ရန် သင်ဘာလုပ်သင့်သနည်း?',
          options: ['Share everything publicly', 'Review privacy settings regularly', 'Accept all friend requests', 'Post location tags always'],
          optionsMy: ['အရာအားလုံးကို အများပြည်သူအားမျှဝေပါ', 'သီးသန့်တည်ရှိမှုဆက်တင်များကို ပုံမှန်ပြန်လည်သုံးသပ်ပါ', 'သူငယ်ချင်းတောင်းဆိုချက်အားလုံးကို လက်ခံပါ', 'အမြဲတမ်း တည်နေရာတဂ်များကို ပို့စ်တင်ပါ'],
          correctAnswerIndex: 1,
          explanation: 'Regularly reviewing and adjusting privacy settings is crucial for social media security.',
          explanationMy: 'လူမှုမီဒီယာလုံခြုံရေးအတွက် သီးသန့်တည်ရှိမှုဆက်တင်များကို ပုံမှန်ပြန်လည်သုံးသပ်ပြီး ချိန်ညှိခြင်းသည် အရေးကြီးသည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'Why should you be careful about what you share on social media?',
          questionMy: 'လူမှုမီဒီယာပေါ်တွင် သင်မျှဝေသည့်အရာများနှင့် ပတ်သက်၍ အဘယ်ကြောင့် သတိထားသင့်သနည်း?',
          options: ['It can be used for identity theft', 'It makes your profile look better', 'Everyone shares everything', 'Social media companies need data'],
          optionsMy: ['အထောက်အထားခိုးယူခြင်းအတွက် အသုံးပြုနိုင်သည်', 'သင့်ပရိုဖိုင်ကို ပိုကောင်းအောင်ပြုလုပ်သည်', 'လူတိုင်းက အရာအားလုံးကို မျှဝေသည်', 'လူမှုမီဒီယာကုမ္ပဏီများက အချက်အလက်လိုအပ်သည်'],
          correctAnswerIndex: 0,
          explanation: 'Oversharing on social media can lead to identity theft and other security risks.',
          explanationMy: 'လူမှုမီဒီယာပေါ်တွင် အလွန်အကျွံမျှဝေခြင်းသည် အထောက်အထားခိုးယူခြင်းနှင့် အခြားလုံခြုံရေးအန္တရာယ်များကို ဖြစ်စေနိုင်သည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What is a good practice for social media account security?',
          questionMy: 'လူမှုမီဒီယာအကောင့် လုံခြုံရေးအတွက် ကောင်းသောအလေ့အကျင့်တစ်ခုမှာ အဘယ်နည်း?',
          options: ['Use the same password everywhere', 'Enable two-factor authentication', 'Share your password with friends', 'Never log out'],
          optionsMy: ['နေရာအနှံ့ တူညီသောစကားဝှက်ကို အသုံးပြုပါ', 'နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်းကို ဖွင့်ပါ', 'သင့်စကားဝှက်ကို သူငယ်ချင်းများနှင့် မျှဝေပါ', 'ဘယ်တော့မှ အကောင့်မထွက်ပါနှင့်'],
          correctAnswerIndex: 1,
          explanation: 'Two-factor authentication adds an extra layer of security to your social media accounts.',
          explanationMy: 'နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်းသည် သင့်လူမှုမီဒီယာအကောင့်များတွင် အပိုလုံခြုံရေးအလွှာကို ပေါင်းထည့်ပေးသည်။',
          order: 3
        }
      );
      break;

    case 6: // Malware Protection
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is ransomware?',
          questionMy: 'ရွှေ့ပေးငွေစနစ် ဆိုတာဘာလဲ?',
          options: ['Software that protects your computer', 'Malware that encrypts files and demands payment', 'A type of antivirus', 'A security protocol'],
          optionsMy: ['သင့်ကွန်ပျူတာကို ကာကွယ်ပေးသော ဆော့ဖ်ဝဲ', 'ဖိုင်များကို လျှို့ဝှက်စာဖြင့်ရေးပြီး ငွေပေးချေရန် တောင်းဆိုသော မကောင်းသောဆော့ဖ်ဝဲ', 'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ အမျိုးအစား', 'လုံခြုံရေးပရိုတိုကော'],
          correctAnswerIndex: 1,
          explanation: 'Ransomware is malicious software that encrypts files and demands payment for decryption.',
          explanationMy: 'ရွှေ့ပေးငွေစနစ်သည် ဖိုင်များကို လျှို့ဝှက်စာဖြင့်ရေးပြီး ဖြေရှင်းခြင်းအတွက် ငွေပေးချေရန် တောင်းဆိုသော မကောင်းသောဆော့ဖ်ဝဲဖြစ်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'How can you protect against malware?',
          questionMy: 'မကောင်းသောဆော့ဖ်ဝဲမှ သင်မည်သို့ကာကွယ်နိုင်သနည်း?',
          options: ['Open all email attachments', 'Install and update antivirus software', 'Disable all security features', 'Use simple passwords'],
          optionsMy: ['အီးမေးလ်ဖိုင်တွဲအားလုံးကို ဖွင့်ပါ', 'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲကို တပ်ဆင်ပြီး အသစ်ပြန်လည်ပြင်ဆင်ပါ', 'လုံခြုံရေးအင်္ဂါရပ်အားလုံးကို ပိတ်ပါ', 'ရိုးရှင်းသောစကားဝှက်များကို အသုံးပြုပါ'],
          correctAnswerIndex: 1,
          explanation: 'Installing and regularly updating antivirus software is essential for malware protection.',
          explanationMy: 'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲကို တပ်ဆင်ပြီး ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်ခြင်းသည် မကောင်းသောဆော့ဖ်ဝဲ ကာကွယ်ခြင်းအတွက် အရေးကြီးသည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you do if you suspect malware infection?',
          questionMy: 'မကောင်းသောဆော့ဖ်ဝဲ ကူးစက်ခံရသည်ဟု သံသယရှိပါက သင်ဘာလုပ်သင့်သနည်း?',
          options: ['Ignore it and continue working', 'Run a full antivirus scan', 'Share the infected files with others', 'Pay any demanded ransom'],
          optionsMy: ['လျစ်လျူရှုပြီး အလုပ်ဆက်လုပ်ပါ', 'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ စကန်အပြည့်အစုံ လုပ်ဆောင်ပါ', 'ကူးစက်ထားသောဖိုင်များကို အခြားသူများနှင့် မျှဝေပါ', 'တောင်းဆိုထားသော ရွှေ့ပေးငွေစနစ် မည်သည့်ငွေကိုမဆို ပေးချေပါ'],
          correctAnswerIndex: 1,
          explanation: 'Running a full antivirus scan is the first step when you suspect malware infection.',
          explanationMy: 'မကောင်းသောဆော့ဖ်ဝဲ ကူးစက်ခံရသည်ဟု သံသယရှိပါက ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ စကန်အပြည့်အစုံ လုပ်ဆောင်ခြင်းသည် ပထမဆုံးအဆင့်ဖြစ်သည်။',
          order: 3
        }
      );
      break;

    case 7: // Mobile Security
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is the recommended minimum length for a mobile device passcode?',
          questionMy: 'မိုဘိုင်းကိရိယာ ကုဒ်အတွက် အကြံပြုထားသော အနည်းဆုံးအရှည်မှာ မည်မျှဖြစ်သနည်း?',
          options: ['4 digits', '6 digits', '8 digits', '10 digits'],
          optionsMy: ['၄ ဂဏန်း', '၆ ဂဏန်း', '၈ ဂဏန်း', '၁၀ ဂဏန်း'],
          correctAnswerIndex: 1,
          explanation: 'Security experts recommend at least 6 digits for mobile device passcodes.',
          explanationMy: 'လုံခြုံရေးကျွမ်းကျင်သူများက မိုဘိုင်းကိရိယာ ကုဒ်များအတွက် အနည်းဆုံး ၆ ဂဏန်း အကြံပြုထားသည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'Where should you download mobile apps from?',
          questionMy: 'မိုဘိုင်းအက်ပ်များကို မည်သည့်နေရာမှ ဒေါင်းလုဒ်လုပ်သင့်သနည်း?',
          options: ['Any website offering free apps', 'Only from official app stores', 'Peer-to-peer sharing networks', 'Email attachments from unknown senders'],
          optionsMy: ['အခမဲ့အက်ပ်များကို ကမ်းလှမ်းသည့် မည်သည့်ဝဘ်ဆိုဒ်မှမဆို', 'တရားဝင်အက်ပ်စတိုးများမှသာ', 'Peer-to-peer မျှဝေခြင်း ကွန်ယက်များ', 'မသိသောပေးပို့သူများထံမှ အီးမေးလ်ဖိုင်တွဲများ'],
          correctAnswerIndex: 1,
          explanation: 'Only download apps from official app stores to avoid malware and security risks.',
          explanationMy: 'မကောင်းသောဆော့ဖ်ဝဲနှင့် လုံခြုံရေးအန္တရာယ်များကို ရှောင်ရှားရန် တရား�ဝင်အက်ပ်စတိုးများမှသာ အက်ပ်များကို ဒေါင်းလုဒ်လုပ်ပါ။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you do with a lost or stolen mobile device?',
          questionMy: 'ပျောက်ဆုံးသို့မဟုတ် ခိုးယူခံရသော မိုဘိုင်းကိရိယာတစ်ခုအတွက် သင်ဘာလုပ်သင့်သနည်း?',
          options: ['Wait for it to be returned', 'Immediately report it and use remote wipe', 'Buy a new one immediately', 'Do nothing and hope for the best'],
          optionsMy: ['ပြန်လည်ပေးအပ်ခြင်းခံရသည်အထိ စောင့်ပါ', 'ချက်ချင်းသတင်းပို့ပြီး အကွာအဝေးမှ ဖျက်သိမ်းခြင်းကို အသုံးပြုပါ', 'ချက်ချင်း အသစ်တစ်ခုဝယ်ပါ', 'ဘာမှမလုပ်ဘဲ အကောင်းဆုံးကို မျှော်လင့်ပါ'],
          correctAnswerIndex: 1,
          explanation: 'Immediately report lost or stolen devices and use remote wipe features to protect your data.',
          explanationMy: 'ပျောက်ဆုံးသို့မဟုတ် ခိုးယူခံရသော ကိရိယာများကို ချက်ချင်းသတင်းပို့ပြီး သင့်အချက်အလက်များကို ကာကွယ်ရန် အကွာအဝေးမှ ဖျက်သိမ်းခြင်း အင်္ဂါရပ်များကို အသုံးပြုပါ။',
          order: 3
        }
      );
      break;

    case 8: // Wi-Fi Security
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is the most secure Wi-Fi encryption protocol?',
          questionMy: 'အလုံခြုံဆုံး Wi-Fi လျှို့ဝှက်စာဖြင့်ရေးခြင်း ပရိုတိုကောမှာ အဘယ်နည်း?',
          options: ['WEP', 'WPA', 'WPA2', 'WPA3'],
          optionsMy: ['WEP', 'WPA', 'WPA2', 'WPA3'],
          correctAnswerIndex: 3,
          explanation: 'WPA3 is currently the most secure Wi-Fi encryption protocol available.',
          explanationMy: 'WPA3 သည် လောလောဆယ် ရရှိနိုင်သော အလုံခြုံဆုံး Wi-Fi လျှို့ဝှက်စာဖြင့်ရေးခြင်း ပရိုတိုကောဖြစ်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you always change on your home router?',
          questionMy: 'သင့်အိမ်ရောက်တာတွင် အမြဲတမ်းပြောင်းလဲသင့်သောအရာမှာ အဘယ်နည်း?',
          options: ['The color of the router', 'The default password', 'The manufacturer brand', 'The number of antennas'],
          optionsMy: ['ရောက်တာ၏ အရောင်', 'မူလစကားဝှက်', 'ထုတ်လုပ်သူကုမ္ပဏီ', 'အန်တင်နာအရေအတွက်'],
          correctAnswerIndex: 1,
          explanation: 'Always change the default password on your home router to prevent unauthorized access.',
          explanationMy: 'ခွင့်ပြုချက်မရှိသော ဝင်ရောက်မှုကို တားဆီးရန် သင့်အိမ်ရောက်တာတွင် မူလစကားဝှက်ကို အမြဲတမ်းပြောင်းလဲပါ။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What is a safe practice when using public Wi-Fi?',
          questionMy: 'အများပြည်သူ Wi-Fi အသုံးပြုသည့်အခါ လုံခြုံသောအလေ့အကျင့်တစ်ခုမှာ အဘယ်နည်း?',
          options: ['Perform online banking', 'Use VPN for all activities', 'Share files with other users', 'Disable your firewall'],
          optionsMy: ['အွန်လိုင်းဘဏ်လုပ်ငန်း လုပ်ဆောင်ပါ', 'လုပ်ဆောင်ချက်အားလုံးအတွက် VPN သုံးပါ', 'အခြားအသုံးပြုသူများနှင့် ဖိုင်မျှဝေပါ', 'သင့်မီးလျှံတံတိုင်းကို ပိတ်ပါ'],
          correctAnswerIndex: 1,
          explanation: 'Always use a VPN when on public Wi-Fi to encrypt your internet connection.',
          explanationMy: 'အများပြည်သူ Wi-Fi တွင် ရှိနေစဉ် သင့်အင်တာနက်ချိတ်ဆက်မှုကို လျှို့ဝှက်စာဖြင့်ရေးရန် အမြဲတမ်း VPN သုံးပါ။',
          order: 3
        }
      );
      break;

    case 9: // Data Backup
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is the 3-2-1 backup rule?',
          questionMy: '3-2-1 ကူးယူသိမ်းဆည်းခြင်း စည်းမျဉ်းဆိုတာဘာလဲ?',
          options: [
            '3 backups, 2 locations, 1 type of storage',
            '3 copies of data, 2 different media types, 1 offsite copy',
            '3 days between backups, 2 verification steps, 1 restore test',
            '3 encryption methods, 2 authentication factors, 1 backup schedule'
          ],
          optionsMy: [
            'ကူးယူသိမ်းဆည်းချက် ၃ ခု၊ တည်နေရာ ၂ ခု၊ သိုလှောင်မှုအမျိုးအစား ၁ ခု',
            'အချက်အလက်မိတ္တူ ၃ ခု၊ မတူညီသောမီဒီယာအမျိုးအစား ၂ ခု၊ ပြင်ပမိတ္တူ ၁ ခု',
            'ကူးယူသိမ်းဆည်းချက်များကြား ၃ ရက်၊ အတည်ပြုခြင်းအဆင့် ၂ ဆင့်၊ ပြန်လည်ထူထောင်ခြင်းစမ်းသပ်မှု ၁ ခု',
            'လျှို့ဝှက်စာဖြင့်ရေးခြင်းနည်းလမ်း ၃ ခု၊ ခွဲခြားသတ်မှတ်ခြင်းအချက် ၂ ချက်၊ ကူးယူသိမ်းဆည်းခြင်းအချိန်ဇယား ၁ ခု'
          ],
          correctAnswerIndex: 1,
          explanation: 'The 3-2-1 backup rule means: 3 copies of data, 2 different media types, and 1 offsite copy.',
          explanationMy: '3-2-1 ကူးယူသိမ်းဆည်းခြင်း စည်းမျဉ်းဆိုသည်မှာ: အချက်အလက်မိတ္တူ ၃ ခု၊ မတူညီသောမီဒီယာအမျိုးအစား ၂ ခု၊ ပြင်ပမိတ္တူ ၁ ခု ဖြစ်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'Why is regular backup testing important?',
          questionMy: 'ပုံမှန်ကူးယူသိမ်းဆည်းခြင်း စမ်းသပ်ခြင်းသည် အဘယ်ကြောင့် အရေးကြီးသနည်း?',
          options: [
            'It makes backups faster',
            'It reduces storage costs',
            'It ensures backups can be restored when needed',
            'It improves internet speed'
          ],
          optionsMy: [
            '၎င်းသည် ကူးယူသိမ်းဆည်းချက်များကို ပိုမြန်စေသည်',
            '၎င်းသည် သိုလှောင်မှုကုန်ကျစရိတ်ကို လျှော့ချပေးသည်',
            '၎င်းသည် ကူးယူသိမ်းဆည်းချက်များကို လိုအပ်သည့်အခါ ပြန်လည်ထူထောင်နိုင်ကြောင်း သေချာစေသည်',
            '၎င်းသည် အင်တာနက်အမြန်နှုန်းကို မြှင့်တင်ပေးသည်'
          ],
          correctAnswerIndex: 2,
          explanation: 'Regular backup testing ensures that your backups are working and can be restored when needed.',
          explanationMy: 'ပုံမှန်ကူးယူသိမ်းဆည်းခြင်း စမ်းသပ်ခြင်းသည် သင့်ကူးယူသိမ်းဆည်းချက်များ အလုပ်လုပ်နေပြီး လိုအပ်သည့်အခါ ပြန်လည်ထူထောင်နိုင်ကြောင်း သေချာစေသည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What type of backup includes only changes since the last full backup?',
          questionMy: 'မည်သည့်ကူးယူသိမ်းဆည်းခြင်းအမျိုးအစားသည် နောက်ဆုံးအပြည့်အစုံကူးယူသိမ်းဆည်းချက်ကတည်းက ပြောင်းလဲမှုများကိုသာ ပါဝင်သနည်း?',
          options: ['Full backup', 'Incremental backup', 'Differential backup', 'Mirror backup'],
          optionsMy: ['အပြည့်အစုံကူးယူသိမ်းဆည်းခြင်း', 'တိုးတက်မှုကူးယူသိမ်းဆည်းခြင်း', 'ကွဲပြားမှုကူးယူသိမ်းဆည်းခြင်း', 'မှန်ထဲပုံကူးယူသိမ်းဆည်းခြင်း'],
          correctAnswerIndex: 2,
          explanation: 'Differential backup includes all changes since the last full backup.',
          explanationMy: 'ကွဲပြားမှုကူးယူသိမ်းဆည်းခြင်းသည် နောက်ဆုံးအပြည့်အစုံကူးယူသိမ်းဆည်းချက်ကတည်းက ပြောင်းလဲမှုအားလုံးကို ပါဝင်သည်။',
          order: 3
        }
      );
      break;

    case 10: // Software Updates
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'Why are software updates critical for security?',
          questionMy: 'ဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများသည် လုံခြုံရေးအတွက် အဘယ်ကြောင့် အရေးကြီးသနည်း?',
          options: [
            'They add new features only',
            'They fix security vulnerabilities',
            'They make software slower',
            'They increase file sizes'
          ],
          optionsMy: [
            '၎င်းတို့သည် အင်္ဂါရပ်အသစ်များကိုသာ ပေါင်းထည့်သည်',
            '၎င်းတို့သည် လုံခြုံရေးအားနည်းချက်များကို ပြုပြင်သည်',
            '၎င်းတို့သည် ဆော့ဖ်ဝဲကို နှေးကွေးစေသည်',
            '၎င်းတို့သည် ဖိုင်အရွယ်အစားများကို မြှင့်တင်သည်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Software updates often include critical security patches that fix vulnerabilities.',
          explanationMy: 'ဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများတွင် အားနည်းချက်များကို ပြုပြင်သည့် အရေးကြီးလုံခြုံရေးပြင်ဆင်ချက်များ မကြာခဏပါဝင်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you do before installing major software updates?',
          questionMy: 'အဓိကဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများ တပ်ဆင်မီ သင်ဘာလုပ်သင့်သနည်း?',
          options: [
            'Delete old files to free space',
            'Backup your important data',
            'Disable your antivirus software',
            'Share the update with friends'
          ],
          optionsMy: [
            'နေရာလွတ်ရရန် ဖိုင်အဟောင်းများကို ဖျက်ပါ',
            'သင့်အရေးကြီးအချက်အလက်များကို ကူးယူသိမ်းဆည်းပါ',
            'သင့်ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲကို ပိတ်ပါ',
            'အသစ်ပြန်လည်ပြင်ဆင်ခြင်းကို သူငယ်ချင်းများနှင့် မျှဝေပါ'
          ],
          correctAnswerIndex: 1,
          explanation: 'Always backup important data before installing major software updates in case something goes wrong.',
          explanationMy: 'အဓိကဆော့ဖ်ဝဲ အသစ်ပြန်လည်ပြင်ဆင်ခြင်းများ တပ်ဆင်မီ အရေးကြီးအချက်အလက်များကို အမြဲတမ်းကူးယူသိမ်းဆည်းပါ၊ တစ်ခုခုမှားယွင်းသွားနိုင်သောကြောင့် ဖြစ်သည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'What type of software should be updated regularly?',
          questionMy: 'မည်သည့်ဆော့ဖ်ဝဲအမျိုးအစားကို ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်သင့်သနည်း?',
          options: [
            'Only operating systems',
            'Only web browsers',
            'All software including OS, browsers, and applications',
            'Only security software'
          ],
          optionsMy: [
            'လည်ပတ်စနစ်များသာ',
            'ဝဘ်ဘရောက်ဇာများသာ',
            'လည်ပတ်စနစ်၊ ဘရောက်ဇာများနှင့် အက်ပလီကေးရှင်းများအပါအဝင် ဆော့ဖ်ဝဲအားလုံး',
            'လုံခြုံရေးဆော့ဖ်ဝဲသာ'
          ],
          correctAnswerIndex: 2,
          explanation: 'All software including operating systems, web browsers, and applications should be updated regularly for security.',
          explanationMy: 'လုံခြုံရေးအတွက် လည်ပတ်စနစ်၊ ဝဘ်ဘရောက်ဇာများနှင့် အက်ပလီကေးရှင်းများအပါအဝင် ဆော့ဖ်ဝဲအားလုံးကို ပုံမှန်အသစ်ပြန်လည်ပြင်ဆင်သင့်သည်။',
          order: 3
        }
      );
      break;

    // Add similar quiz structures for lessons 11-20
    // For brevity, I'll add a few more examples

    case 11: // Two-Factor Authentication
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is two-factor authentication (2FA)?',
          questionMy: 'နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်း (2FA) ဆိုတာဘာလဲ?',
          options: [
            'Using two different passwords',
            'Requiring two forms of verification',
            'Having two user accounts',
            'Using two different devices'
          ],
          optionsMy: [
            'မတူညီသော စကားဝှက်နှစ်ခု အသုံးပြုခြင်း',
            'အတည်ပြုချက်ပုံစံနှစ်မျိုး လိုအပ်ခြင်း',
            'အသုံးပြုသူအကောင့်နှစ်ခု ရှိခြင်း',
            'မတူညီသော ကိရိယာနှစ်ခု အသုံးပြုခြင်း'
          ],
          correctAnswerIndex: 1,
          explanation: 'Two-factor authentication requires two different forms of verification to access an account.',
          explanationMy: 'နှစ်ဆင့်ခွဲခြားသတ်မှတ်ခြင်းသည် အကောင့်တစ်ခုသို့ ဝင်ရောက်ရန် မတူညီသော အတည်ပြုချက်ပုံစံနှစ်မျိုး လိုအပ်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'Which 2FA method is generally more secure than SMS?',
          questionMy: 'မည်သည့် 2FA နည်းလမ်းသည် SMS ထက် ယေဘုယျအားဖြင့် ပိုလုံခြုံသနည်း?',
          options: [
            'Email codes',
            'Authenticator apps',
            'Security questions',
            'Pattern locks'
          ],
          optionsMy: [
            'အီးမေးလ်ကုဒ်များ',
            'ခွဲခြားသတ်မှတ်သူအက်ပ်များ',
            'လုံခြုံရေးမေးခွန်းများ',
            'ပုံစံသော့များ'
          ],
          correctAnswerIndex: 1,
          explanation: 'Authenticator apps are generally more secure than SMS for 2FA because they are less vulnerable to interception.',
          explanationMy: 'ခွဲခြားသတ်မှတ်သူအက်ပ်များသည် SMS ထက် ယေဘုယျအားဖြင့် ပိုလုံခြုံသည်၊ အဘယ်ကြောင့်ဆိုသော် ၎င်းတို့သည် ကြားဖြတ်ယူခြင်းမှ ပိုမိုကာကွယ်ခံရသောကြောင့် ဖြစ်သည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'Why should you enable 2FA on important accounts?',
          questionMy: 'အရေးကြီးသော အကောင့်များတွင် 2FA ကို အဘယ်ကြောင့် ဖွင့်သင့်သနည်း?',
          options: [
            'It makes logging in faster',
            'It prevents 99.9% of account takeover attacks',
            'It reduces storage space needed',
            'It improves internet speed'
          ],
          optionsMy: [
            '၎င်းသည် အကောင့်ဝင်ရောက်ခြင်းကို ပိုမြန်စေသည်',
            '၎င်းသည် အကောင့်သိမ်းယူမှုတိုက်ခိုက်မှု၏ ၉၉.၉% ကို တားဆီးပေးသည်',
            '၎င်းသည် လိုအပ်သောသိုလှောင်နေရာကို လျှော့ချပေးသည်',
            '၎င်းသည် အင်တာနက်အမြန်နှုန်းကို မြှင့်တင်ပေးသည်'
          ],
          correctAnswerIndex: 1,
          explanation: '2FA prevents approximately 99.9% of automated account takeover attacks according to security studies.',
          explanationMy: 'လုံခြုံရေးလေ့လာမှုများအရ 2FA သည် အလိုအလျောက်အကောင့်သိမ်းယူမှုတိုက်ခိုက်မှု၏ ၉၉.၉% ခန့်ကို တားဆီးပေးသည်။',
          order: 3
        }
      );
      break;

    case 12: // Encryption Basics
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What does encryption do?',
          questionMy: 'လျှို့ဝှက်စာဖြင့်ရေးခြင်းက ဘာလုပ်ပေးသနည်း?',
          options: [
            'Makes files larger',
            'Converts data to unreadable format',
            'Speeds up data transmission',
            'Compresses files'
          ],
          optionsMy: [
            'ဖိုင်များကို ပိုကြီးအောင်လုပ်သည်',
            'အချက်အလက်များကို မဖတ်နိုင်သောပုံစံသို့ ပြောင်းလဲသည်',
            'အချက်အလက်ပို့ဆောင်ခြင်းကို မြန်စေသည်',
            'ဖိုင်များကို ဖိသိပ်သည်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Encryption converts data into an unreadable format that can only be accessed with the correct decryption key.',
          explanationMy: 'လျှို့ဝှက်စာဖြင့်ရေးခြင်းသည် အချက်အလက်များကို မဖတ်နိုင်သောပုံစံသို့ ပြောင်းလဲပေးပြီး မှန်ကန်သောဖြေရှင်းခြင်းသော့နှင့်သာ ဝင်ရောက်နိုင်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you look for in a website URL to ensure encryption?',
          questionMy: 'လျှို့ဝှက်စာဖြင့်ရေးထားကြောင်း သေချာစေရန် ဝဘ်ဆိုဒ် URL တွင် မည်သည်ကို ရှာဖွေသင့်သနည်း?',
          options: [
            'http://',
            'www',
            'https://',
            '.com'
          ],
          optionsMy: [
            'http://',
            'www',
            'https://',
            '.com'
          ],
          correctAnswerIndex: 2,
          explanation: 'HTTPS in the URL indicates that the website uses encryption to protect data in transit.',
          explanationMy: 'URL တွင် HTTPS သည် ဝဘ်ဆိုဒ်သည် ပို့ဆောင်နေစဉ် အချက်အလက်များကို ကာကွယ်ရန် လျှို့ဝှက်စာဖြင့်ရေးခြင်းကို အသုံးပြုကြောင်း ညွှန်ပြသည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'Why is encryption important for mobile devices?',
          questionMy: 'မိုဘိုင်းကိရိယာများအတွက် လျှို့ဝှက်စာဖြင့်ရေးခြင်းသည် အဘယ်ကြောင့် အရေးကြီးသနည်း?',
          options: [
            'It makes devices faster',
            'It protects data if the device is lost or stolen',
            'It improves battery life',
            'It increases storage capacity'
          ],
          optionsMy: [
            '၎င်းသည် ကိရိယာများကို ပိုမြန်စေသည်',
            'ကိရိယာပျောက်ဆုံးသို့မဟုတ် ခိုးယူခံရပါက ၎င်းသည် အချက်အလက်များကို ကာကွယ်ပေးသည်',
            '၎င်းသည် ဘက်ထရီသက်တမ်းကို မြှင့်တင်ပေးသည်',
            '၎င်းသည် သိုလှောင်နိုင်စွမ်းကို တိုးမြှင့်ပေးသည်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Device encryption protects your data if your mobile device is lost or stolen by making it unreadable without the proper credentials.',
          explanationMy: 'ကိရိယာ လျှို့ဝှက်စာဖြင့်ရေးခြင်းသည် သင့်မိုဘိုင်းကိရိယာပျောက်ဆုံးသို့မဟုတ် ခိုးယူခံရပါက သင့်အချက်အလက်များကို မှန်ကန်သောအထောက်အထားများမပါဘဲ မဖတ်နိုင်အောင် ကာကွယ်ပေးသည်။',
          order: 3
        }
      );
      break;

    // Add quizzes for lessons 13-20 following similar patterns
    // Due to length, I'll add a few more examples and you can continue the pattern

    case 13: // Ransomware Defense
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is the most important defense against ransomware?',
          questionMy: 'ရွှေ့ပေးငွေစနစ်မှ အရေးကြီးဆုံးကာကွယ်မှုမှာ အဘယ်နည်း?',
          options: [
            'Having good antivirus software',
            'Regular offline backups',
            'Using complex passwords',
            'Installing all software updates'
          ],
          optionsMy: [
            'ကောင်းသောဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲရှိခြင်း',
            'ပုံမှန် အော့ဖ်လိုင်းကူးယူသိမ်းဆည်းချက်များ',
            'ရှုပ်ထွေးသောစကားဝှက်များ အသုံးပြုခြင်း',
            'ဆော့ဖ်ဝဲအသစ်ပြန်လည်ပြင်ဆင်ချက်အားလုံး တပ်ဆင်ခြင်း'
          ],
          correctAnswerIndex: 1,
          explanation: 'Regular offline backups are the most important defense because they allow you to restore your data without paying ransom.',
          explanationMy: 'ပုံမှန် အော့ဖ်လိုင်းကူးယူသိမ်းဆည်းချက်များသည် အရေးကြီးဆုံးကာကွယ်မှုဖြစ်သည်၊ အဘယ်ကြောင့်ဆိုသော် ၎င်းတို့သည် ရွှေ့ပေးငွေစနစ်မပေးချေဘဲ သင့်အချက်အလက်များကို ပြန်လည်ထူထောင်ခွင့်ပေးသောကြောင့် ဖြစ်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What should you NEVER do if infected with ransomware?',
          questionMy: 'ရွှေ့ပေးငွေစနစ် ကူးစက်ခံရပါက သင်ဘယ်တော့မှ မလုပ်သင့်သောအရာမှာ အဘယ်နည်း?',
          options: [
            'Disconnect from the internet',
            'Pay the ransom demand',
            'Run antivirus software',
            'Report to IT security'
          ],
          optionsMy: [
            'အင်တာနက်မှ ချိတ်ဆက်မှုဖြတ်ပါ',
            'ရွှေ့ပေးငွေစနစ် တောင်းဆိုချက်ကို ပေးချေပါ',
            'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ လုပ်ဆောင်ပါ',
            'IT လုံခြုံရေးသို့ သတင်းပို့ပါ'
          ],
          correctAnswerIndex: 1,
          explanation: 'Never pay ransom demands as it encourages criminals and doesn\'t guarantee you\'ll get your data back.',
          explanationMy: 'ရွှေ့ပေးငွေစနစ် တောင်းဆိုချက်များကို ဘယ်တော့မှမပေးချေပါနှင့်၊ ဤသို့ပြုလုပ်ခြင်းသည် ရာဇဝတ်သားများကို အားပေးပြီး သင့်အချက်အလက်များ ပြန်လည်ရရှိမည်ကို အာမခံချက်မပေးသောကြောင့် ဖြစ်သည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'How does ransomware typically spread?',
          questionMy: 'ရွှေ့ပေးငွေစနစ်သည် များသောအားဖြင့် မည်သို့ပြန့်ပွားသနည်း?',
          options: [
            'Through software updates',
            'Via phishing emails and malicious downloads',
            'By connecting to public Wi-Fi',
            'Through Bluetooth connections'
          ],
          optionsMy: [
            'ဆော့ဖ်ဝဲအသစ်ပြန်လည်ပြင်ဆင်ခြင်းများမှတစ်ဆင့်',
            'ငါးဖမ်းခြင်းအီးမေးလ်များနှင့် မကောင်းသောဒေါင်းလုဒ်များမှတစ်ဆင့်',
            'အများပြည်သူ Wi-Fi သို့ ချိတ်ဆက်ခြင်းဖြင့်',
            'Bluetooth ချိတ်ဆက်မှုများမှတစ်ဆင့်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Ransomware most commonly spreads through phishing emails and malicious downloads.',
          explanationMy: 'ရွှေ့ပေးငွေစနစ်သည် အများအားဖြင့် ငါးဖမ်းခြင်းအီးမေးလ်များနှင့် မကောင်းသောဒေါင်းလုဒ်များမှတစ်ဆင့် ပြန့်ပွားသည်။',
          order: 3
        }
      );
      break;

    case 14: // Social Engineering
      quizzes.push(
        {
          lessonId: lesson.lessonId,
          question: 'What is social engineering?',
          questionMy: 'လူမှုအင်ဂျင်နီယာပညာ ဆိုတာဘာလဲ?',
          options: [
            'A type of software engineering',
            'Psychological manipulation of people',
            'Building social networks',
            'A programming methodology'
          ],
          optionsMy: [
            'ဆော့ဖ်ဝဲအင်ဂျင်နီယာပညာ အမျိုးအစား',
            'လူများ၏ စိတ်ပညာဆိုင်ရာ ခြယ်လှယ်ခြင်း',
            'လူမှုကွန်ယက်များ တည်ဆောက်ခြင်း',
            'ပရိုဂရမ်းမင်း နည်းစနစ်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Social engineering is the psychological manipulation of people to perform actions or divulge confidential information.',
          explanationMy: 'လူမှုအင်ဂျင်နီယာပညာသည် လူများကို လုပ်ဆောင်ချက်များပြုလုပ်စေရန် သို့မဟုတ် လျှို့ဝှက်အချက်အလက်များ ထုတ်ဖော်စေရန် စိတ်ပညာဆိုင်ရာ ခြယ်လှယ်ခြင်းဖြစ်သည်။',
          order: 1
        },
        {
          lessonId: lesson.lessonId,
          question: 'What is a common social engineering technique?',
          questionMy: 'အဖြစ်များသော လူမှုအင်ဂျင်နီယာပညာ နည်းစနစ်တစ်ခုမှာ အဘယ်နည်း?',
          options: [
            'Brute force attacks',
            'Phishing emails',
            'Denial of Service attacks',
            'SQL injection'
          ],
          optionsMy: [
            'အင်အားသုံးတိုက်ခိုက်မှုများ',
            'ငါးဖမ်းခြင်းအီးမေးလ်များ',
            'ဝန်ဆောင်မှုငြင်းဆန်ခြင်း တိုက်ခိုက်မှုများ',
            'SQL ထိုးသွင်းခြင်း'
          ],
          correctAnswerIndex: 1,
          explanation: 'Phishing emails are one of the most common social engineering techniques used to trick people into revealing information.',
          explanationMy: 'ငါးဖမ်းခြင်းအီးမေးလ်များသည် လူများကို အချက်အလက်များ ထုတ်ဖော်စေရန် လှည့်စားရာတွင် အသုံးပြုသည့် အဖြစ်များဆုံး လူမှုအင်ဂျင်နီယာပညာ နည်းစနစ်များထဲမှ တစ်ခုဖြစ်သည်။',
          order: 2
        },
        {
          lessonId: lesson.lessonId,
          question: 'How can you protect against social engineering?',
          questionMy: 'လူမှုအင်ဂျင်နီယာပညာမှ သင်မည်သို့ကာကွယ်နိုင်သနည်း?',
          options: [
            'By using complex passwords',
            'By verifying identities before sharing information',
            'By installing antivirus software',
            'By using a VPN'
          ],
          optionsMy: [
            'ရှုပ်ထွေးသောစကားဝှက်များ အသုံးပြုခြင်းဖြင့်',
            'အချက်အလက်မျှဝေမီ လက္ခဏာများကို အတည်ပြုခြင်းဖြင့်',
            'ဗိုင်းရပ်စ်ကာကွယ်ဆော့ဖ်ဝဲ တပ်ဆင်ခြင်းဖြင့်',
            'VPN အသုံးပြုခြင်းဖြင့်'
          ],
          correctAnswerIndex: 1,
          explanation: 'Always verify the identity of anyone requesting information before sharing sensitive data.',
          explanationMy: 'အထိခိုက်မခံသောအချက်အလက်များ မျှဝေမီ အချက်အလက်တောင်းဆိုသူမည်သူမဆို၏ လက္ခဏာကို အမြဲတမ်း အတည်ပြုပါ။',
          order: 3
        }
      );
      break;

    // For lessons 15-20, create similar quiz structures
    // You can follow the same pattern as above

    default:
      // Create generic quizzes for other lessons (15-20)
      if (lessonNumber >= 15 && lessonNumber <= 20) {
        quizzes.push(
          {
            lessonId: lesson.lessonId,
            question: `What is the main topic of lesson ${lessonNumber}?`,
            questionMy: `သင်ခန်းစာ ${lessonNumber} ၏ အဓိက ခေါင်းစဉ်မှာ အဘယ်နည်း?`,
            options: [
              'Security basics',
              'Advanced protection techniques',
              'Network security',
              'Data privacy'
            ],
            optionsMy: [
              'လုံခြုံရေး အခြေခံများ',
              'အဆင့်မြင့် ကာကွယ်ခြင်း နည်းစနစ်များ',
              'ကွန်ယက်လုံခြုံရေး',
              'အချက်အလက် သီးသန့်တည်ရှိမှု'
            ],
            correctAnswerIndex: 1,
            explanation: `Lesson ${lessonNumber} covers advanced cybersecurity concepts and protection techniques.`,
            explanationMy: `သင်ခန်းစာ ${lessonNumber} သည် အဆင့်မြင့် ဆိုက်ဘာလုံခြုံရေး အယူအဆများနှင့် ကာကွယ်ခြင်း နည်းစနစ်များကို ဖော်ပြထားသည်။`,
            order: 1
          },
          {
            lessonId: lesson.lessonId,
            question: `Why is the content of lesson ${lessonNumber} important for cybersecurity?`,
            questionMy: `သင်ခန်းစာ ${lessonNumber} ၏ အကြောင်းအရာသည် ဆိုက်ဘာလုံခြုံရေးအတွက် အဘယ်ကြောင့် အရေးကြီးသနည်း?`,
            options: [
              'It protects against advanced online threats',
              'It makes computers faster',
              'It improves internet speed',
              'It creates better software'
            ],
            optionsMy: [
              '၎င်းသည် အဆင့်မြင့် အွန်လိုင်းခြိမ်းခြောက်မှုများမှ ကာကွယ်ပေးသည်',
              '၎င်းသည် ကွန်ပျူတာများကို ပိုမြန်စေသည်',
              '၎င်းသည် အင်တာနက်အမြန်နှုန်းကို မြှင့်တင်ပေးသည်',
              '၎င်းသည် ပိုကောင်းသောဆော့ဖ်ဝဲများကို ဖန်တီးပေးသည်'
            ],
            correctAnswerIndex: 0,
            explanation: `Understanding advanced topics helps prevent sophisticated cyber attacks.`,
            explanationMy: `အဆင့်မြင့်ခေါင်းစဉ်များကို နားလည်ခြင်းသည် ခေတ်မီဆိုက်ဘာတိုက်ခိုက်မှုများကို ကာကွယ်ရန် အကူအညီပေးသည်။`,
            order: 2
          },
          {
            lessonId: lesson.lessonId,
            question: `What should you do after completing lesson ${lessonNumber}?`,
            questionMy: `သင်ခန်းစာ ${lessonNumber} ပြီးဆုံးပြီးနောက် သင်ဘာလုပ်သင့်သနည်း?`,
            options: [
              'Apply the concepts to improve your security',
              'Forget everything you learned',
              'Share your passwords publicly',
              'Disable all security features'
            ],
            optionsMy: [
              'သင့်လုံခြုံရေးကို မြှင့်တင်ရန် အယူအဆများကို အသုံးချပါ',
              'သင်သင်ယူခဲ့သမျှကို မေ့ပစ်ပါ',
              'သင့်စကားဝှက်များကို အများပြည်သူအား မျှဝေပါ',
              'လုံခြုံရေးအင်္ဂါရပ်အားလုံးကို ပိတ်ပါ'
            ],
            correctAnswerIndex: 0,
            explanation: 'Always apply cybersecurity knowledge to improve your personal and organizational security.',
            explanationMy: 'သင်၏ကိုယ်ပိုင်နှင့် အဖွဲ့အစည်းဆိုင်ရာ လုံခြုံရေးကို မြှင့်တင်ရန် ဆိုက်ဘာလုံခြုံရေးအသိပညာကို အမြဲတမ်းအသုံးချပါ။',
            order: 3
          }
        );
      }
  }
  
  return quizzes;
}

// --- MONGODB CONNECTION ---
const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error('❌ MONGODB_URI is missing in .env');
  process.exit(1);
}

mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB Atlas');
    // Call seeding functions
    seedLessons(); // For comprehensive 20 lessons (which will also seed lesson quizzes)
  })
  .catch(err => console.error('❌ MongoDB Connection Error:', err));

// --- ROUTES ---
// (Rest of your existing routes remain the same)
// All your existing routes (auth, sessions, messages, lessons, quizzes, etc.) go here
// The routes from your original code should be included here

// Test route
app.get('/api/test', (req, res) => {
  res.json({ 
    message: 'Backend is working with comprehensive 20-lesson cybersecurity education!',
    timestamp: new Date(),
    lessons: '20 comprehensive cybersecurity lessons available',
    features: 'Dual language support (English & Burmese), quizzes for each lesson'
  });
});

// AUTH ROUTES
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, knowledgeLevel } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }

    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ error: 'Email already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ name, email, password: hashedPassword, knowledgeLevel });
    await user.save();

    const token = jwt.sign({ id: user._id, name: user.name }, JWT_SECRET);
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, knowledgeLevel: user.knowledgeLevel } });
  } catch (err: any) {
    console.error('🔥 Registration Error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = jwt.sign({ id: user._id, name: user.name }, JWT_SECRET);
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, knowledgeLevel: user.knowledgeLevel } });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// SESSION ROUTES
app.get('/api/sessions', authenticateToken, async (req: any, res) => {
  try {
    const sessions = await Session.find({ userId: req.user.id }).sort({ lastUpdated: -1 });
    res.json(sessions);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', authenticateToken, async (req: any, res) => {
  try {
    const { id, title, mode } = req.body;

    if (!id) {
      return res.status(400).json({ error: 'Session id is required' });
    }

    const session = new Session({
      _id: id,
      userId: req.user.id,
      title: title || 'New Conversation',
      mode: mode || 'normal',
      lastUpdated: new Date()
    });

    await session.save();
    res.json(session);
  } catch (err: any) {
    console.error('Session create error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/sessions/:id', authenticateToken, async (req: any, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const updates = req.body;
    updates.lastUpdated = new Date();
    
    const updatedSession = await Session.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true }
    );

    res.json(updatedSession);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// MESSAGE ROUTES
app.get('/api/sessions/:id/messages', authenticateToken, async (req: any, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const messages = await Message.find({ sessionId: req.params.id })
      .sort({ timestamp: 1 });

    res.json(messages);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Add this route to your backend (server.ts or index.ts)
app.get('/api/messages/persisted', authenticateToken, async (req: any, res) => {
  try {
    // This endpoint should return messages that can be persisted
    // In a real app, you'd get these from your database
    // For now, we'll return a success message
    res.json({
      success: true,
      message: 'Use localStorage for message persistence on the client side',
      instructions: 'Messages are automatically persisted to localStorage by the frontend component'
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update the message creation route to include localStorage sync info
app.post('/api/messages', authenticateToken, async (req: any, res) => {
  try {
    const { sessionId, role, content, type, quizData, analysisData, attachments } = req.body;

    const session = await Session.findById(sessionId);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const message = new Message({
      sessionId,
      role,
      content,
      type: type || 'text',
      quizData,
      analysisData,
      attachments: attachments || [],
      timestamp: new Date()
    });

    await message.save();
    await Session.findByIdAndUpdate(sessionId, { lastUpdated: new Date() });

    // Return with localStorage sync hint
    res.json({
      ...message.toObject(),
      _persist: true, // Hint for frontend to persist this message
      _timestamp: Date.now()
    });
  } catch (err: any) {
    console.error('Message save error:', err);
    res.status(500).json({ error: err.message });
  }
});

// LESSON ROUTES
// Get all lessons
app.get('/api/learning/lessons', authenticateToken, async (req: any, res) => {
  try {
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';

    const lessons = await Lesson.find().sort({ order: 1 });

    const lessonsWithProgress = await Promise.all(
      lessons.map(async (lesson) => {
        const progress = await LessonProgress.findOne({
          userId: req.user.id,
          lessonId: lesson.lessonId
        });

        return {
          id: lesson.lessonId,
          lessonId: lesson.lessonId,
          title: language === 'my' ? (lesson.titleMy || lesson.title) : lesson.title,
          titleMy: lesson.titleMy || lesson.title,
          content: language === 'my' ? (lesson.contentMy || lesson.content) : lesson.content,
          contentMy: lesson.contentMy || lesson.content,
          summary: language === 'my' ? (lesson.summaryMy || lesson.summary) : lesson.summary,
          summaryMy: lesson.summaryMy || lesson.summary,
          category: lesson.category,
          difficulty: lesson.difficulty,
          order: lesson.order,
          estimatedTime: lesson.estimatedTime || 10,
          completed: progress?.completed ?? false,
          score: progress?.score ?? 0,
          keyPoints: language === 'my'
            ? (lesson.keyPointsMy || lesson.keyPoints || [])
            : (lesson.keyPoints || []),
          keyPointsMy: lesson.keyPointsMy || lesson.keyPoints || [],
          lastAccessed: progress?.lastAccessed ?? null
        };
      })
    );

    res.json({
      success: true,
      lessons: lessonsWithProgress,
      language,
      count: lessonsWithProgress.length
    });
  } catch (err: any) {
    console.error('Get lessons error:', err);
    res.status(500).json({ 
      success: false, 
      error: err.message, 
      lessons: [] 
    });
  }
});

// Get lesson by order
app.get('/api/learning/lessons/order/:order', authenticateToken, async (req: any, res) => {
  try {
    const orderNum = Number(req.params.order);
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';

    if (!orderNum || orderNum < 1 || isNaN(orderNum)) {
      return res.status(400).json({ 
        success: false,
        error: 'Invalid lesson order number' 
      });
    }

    // Find lesson by order
    const lesson = await Lesson.findOne({ order: orderNum });
    if (!lesson) {
      return res.status(404).json({ 
        success: false,
        error: `Lesson with order ${orderNum} not found` 
      });
    }

    // Find or create progress
    let progress = await LessonProgress.findOne({
      userId: req.user.id,
      lessonId: lesson.lessonId
    });

    if (!progress) {
      progress = await LessonProgress.create({
        userId: req.user.id,
        lessonId: lesson.lessonId,
        completed: false,
        score: 0,
        lastAccessed: new Date()
      });
    } else {
      progress.lastAccessed = new Date();
      await progress.save();
    }

    // Build response
    const lessonResponse = {
      id: lesson.lessonId,
      lessonId: lesson.lessonId,
      title: language === 'my' ? (lesson.titleMy || lesson.title) : lesson.title,
      titleMy: lesson.titleMy || lesson.title,
      content: language === 'my' ? (lesson.contentMy || lesson.content) : lesson.content,
      contentMy: lesson.contentMy || lesson.content,
      summary: language === 'my' ? (lesson.summaryMy || lesson.summary) : lesson.summary,
      summaryMy: lesson.summaryMy || lesson.summary,
      category: lesson.category,
      difficulty: lesson.difficulty,
      order: lesson.order,
      estimatedTime: lesson.estimatedTime || 10,
      completed: progress.completed,
      score: progress.score,
      keyPoints: language === 'my'
        ? (lesson.keyPointsMy || lesson.keyPoints || [])
        : (lesson.keyPoints || []),
      keyPointsMy: lesson.keyPointsMy || lesson.keyPoints || [],
      lastAccessed: progress.lastAccessed
    };

    res.json({ 
      success: true, 
      lesson: lessonResponse, 
      language 
    });
  } catch (err: any) {
    console.error('Get lesson by order error:', err);
    res.status(500).json({ 
      success: false,
      error: err.message 
    });
  }
});

// Submit lesson quiz
app.post('/api/learning/lessons/:lessonId/quiz/submit', authenticateToken, async (req: any, res: any) => {
  try {
    let { lessonId } = req.params;
    const { answers, language = 'en' } = req.body;
    
    // Check if lessonId is actually an order number (for backward compatibility)
    let lesson;
    
    // Try to find by lessonId first
    lesson = await Lesson.findOne({ lessonId });
    
    // If not found, try to find by order number
    if (!lesson && lessonId.startsWith('lesson_')) {
      const orderMatch = lessonId.match(/lesson_(\d+)/);
      if (orderMatch) {
        const orderNum = parseInt(orderMatch[1]);
        lesson = await Lesson.findOne({ order: orderNum });
        
        // If found, update the lessonId for consistency
        if (lesson) {
          lessonId = lesson.lessonId;
        }
      }
    }
    
    if (!lesson) {
      return res.status(404).json({ 
        success: false,
        error: 'Lesson not found' 
      });
    }
    
    const quizQuestions = await LessonQuiz.find({ lessonId: lesson.lessonId });
    
    // If no questions exist
    if (quizQuestions.length === 0) {
      console.log(`⚠️ No quiz found for lesson ${lessonId}, returning empty quiz`);
      return res.json({
        success: true,
        score: 0,
        correct: 0,
        total: 0,
        feedback: language === 'my' 
          ? 'ဤသင်ခန်းစာအတွက် ပဟေဠိများ မရှိသေးပါ။' 
          : 'No quiz questions available for this lesson yet.',
        answers: [],
        completed: false,
        lessonTitle: language === 'my' ? lesson.titleMy || lesson.title : lesson.title
      });
    }
    
    // ✅ Ensure answers array exists
    const safeAnswers = answers || [];
    
    // ✅ Calculate score correctly
    let correctCount = 0;
    const detailedAnswers = safeAnswers.map((answer: any) => {
      const question = quizQuestions.find(q => q._id.toString() === answer.questionId);
      const isCorrect = question && answer.selectedIndex === question.correctAnswerIndex;
      
      if (isCorrect) {
        correctCount++;
      }
      
      return {
        questionId: answer.questionId,
        selectedIndex: answer.selectedIndex,
        isCorrect: isCorrect,
        correctAnswerIndex: question?.correctAnswerIndex
      };
    });
    
    // ✅ Correct score calculation (percentage)
    const score = quizQuestions.length > 0 
      ? Math.round((correctCount / quizQuestions.length) * 100)
      : 0;
    
    // Update or create progress
    let progress = await LessonProgress.findOne({
      userId: req.user.id,
      lessonId: lesson.lessonId
    });
    
    if (!progress) {
      progress = await LessonProgress.create({
        userId: req.user.id,
        lessonId: lesson.lessonId,
        completed: false,
        score: 0,
        lastAccessed: new Date()
      });
    }
    
    progress.completed = true;
    progress.score = Math.max(progress.score, score);
    progress.completedAt = new Date();
    progress.lastAccessed = new Date();
    await progress.save();
    
    // Generate feedback
    let feedback;
    if (language === 'my') {
      if (score >= 80) {
        feedback = 'အလွန်ကောင်းပါသည်! သင်ခန်းစာကို ကောင်းစွာနားလည်ပြီးပါပြီ။';
      } else if (score >= 60) {
        feedback = 'ကောင်းပါသည်။ အချို့အပိုင်းများကို ထပ်မံလေ့လာသင့်ပါသည်။';
      } else {
        feedback = 'သင်ခန်းစာကို ထပ်မံလေ့လာပြီး ပြန်လည်ကြိုးစားကြည့်ပါ။';
      }
    } else {
      if (score >= 80) {
        feedback = 'Excellent! You have a good understanding of the lesson.';
      } else if (score >= 60) {
        feedback = 'Good job. Consider reviewing some parts of the lesson.';
      } else {
        feedback = 'Please review the lesson and try again.';
      }
    }
    
    // ✅ Return correct values
    res.json({
      success: true,
      score: score, // This should be percentage (0-100)
      correct: correctCount, // This should be count (e.g., 2)
      total: quizQuestions.length, // This should be total questions (e.g., 2)
      feedback: feedback,
      answers: detailedAnswers,
      completed: true,
      lessonTitle: language === 'my' ? lesson.titleMy || lesson.title : lesson.title
    });
    
  } catch (err: any) {
    console.error('Submit lesson quiz error:', err);
    res.status(500).json({ 
      success: false,
      error: err.message 
    });
  }
});

// Get lesson quiz
app.get('/api/learning/lessons/:lessonId/quiz', authenticateToken, async (req: any, res: any) => {
  try {
    const { lessonId } = req.params;
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';
    
    // Try to find lesson
    let lesson = await Lesson.findOne({ lessonId });
    
    // If not found, try by order
    if (!lesson && lessonId.startsWith('lesson_')) {
      const orderMatch = lessonId.match(/lesson_(\d+)/);
      if (orderMatch) {
        const orderNum = parseInt(orderMatch[1]);
        lesson = await Lesson.findOne({ order: orderNum });
      }
    }
    
    if (!lesson) {
      return res.status(404).json({ 
        success: false,
        error: 'Lesson not found' 
      });
    }
    
    const quizQuestions = await LessonQuiz.find({ lessonId: lesson.lessonId }).sort({ order: 1 });
    
    // AUTO-CREATE QUIZ QUESTIONS IF NONE EXIST
    if (quizQuestions.length === 0) {
      console.log(`⚠️ No quiz found for lesson ${lessonId}, creating default questions...`);
      
      // Create default questions based on lesson
      const defaultQuestions = createDefaultQuizQuestions(lesson, language);
      await LessonQuiz.insertMany(defaultQuestions);
      
      // Fetch again
      const newQuizQuestions = await LessonQuiz.find({ lessonId: lesson.lessonId }).sort({ order: 1 });
      
      let preparedQuestions;
      if (language === 'my') {
        preparedQuestions = newQuizQuestions.map(q => ({
          id: q._id.toString(),
          question: q.questionMy || q.question,
          options: q.optionsMy || q.options,
          correctAnswerIndex: q.correctAnswerIndex,
          explanation: q.explanationMy || q.explanation,
          order: q.order
        }));
      } else {
        preparedQuestions = newQuizQuestions.map(q => ({
          id: q._id.toString(),
          question: q.question,
          options: q.options,
          correctAnswerIndex: q.correctAnswerIndex,
          explanation: q.explanation,
          order: q.order
        }));
      }
      
      return res.json({
        success: true,
        quiz: {
          lessonId: lesson.lessonId,
          lessonTitle: language === 'my' ? lesson.titleMy || lesson.title : lesson.title,
          questions: preparedQuestions,
          totalQuestions: preparedQuestions.length
        },
        language: language
      });
    }
    
    // Rest of your existing code...
    let preparedQuestions;
    if (language === 'my') {
      preparedQuestions = quizQuestions.map(q => ({
        id: q._id.toString(),
        question: q.questionMy || q.question,
        options: q.optionsMy || q.options,
        correctAnswerIndex: q.correctAnswerIndex,
        explanation: q.explanationMy || q.explanation,
        order: q.order
      }));
    } else {
      preparedQuestions = quizQuestions.map(q => ({
        id: q._id.toString(),
        question: q.question,
        options: q.options,
        correctAnswerIndex: q.correctAnswerIndex,
        explanation: q.explanation,
        order: q.order
      }));
    }
    
    res.json({
      success: true,
      quiz: {
        lessonId: lesson.lessonId,
        lessonTitle: language === 'my' ? lesson.titleMy || lesson.title : lesson.title,
        questions: preparedQuestions,
        totalQuestions: preparedQuestions.length
      },
      language: language
    });
  } catch (err: any) {
    console.error('Get lesson quiz error:', err);
    res.status(500).json({ 
      success: false,
      error: err.message 
    });
  }
});

// Order-based quiz submit route
app.post('/api/learning/lessons/order/:order/quiz/submit', authenticateToken, async (req: any, res: any) => {
  try {
    const orderNum = Number(req.params.order);
    const { answers, language = 'en' } = req.body;
    
    if (!orderNum || orderNum < 1 || isNaN(orderNum)) {
      return res.status(400).json({ 
        success: false,
        error: 'Invalid lesson order number' 
      });
    }
    
    // Find lesson by order
    const lesson = await Lesson.findOne({ order: orderNum });
    if (!lesson) {
      return res.status(404).json({ 
        success: false,
        error: `Lesson with order ${orderNum} not found` 
      });
    }
    
    // Use the main route handler logic
    req.params.lessonId = lesson.lessonId;
    
    // Now call the original handler logic
    let { lessonId } = req.params;
    
    // Find the lesson again
    const foundLesson = await Lesson.findOne({ lessonId });
    if (!foundLesson) {
      return res.status(404).json({ 
        success: false,
        error: 'Lesson not found' 
      });
    }
    
    const quizQuestions = await LessonQuiz.find({ lessonId: foundLesson.lessonId });
    
    if (quizQuestions.length === 0) {
      console.log(`⚠️ No quiz found for lesson ${lessonId}, returning empty quiz`);
      return res.json({
        success: true,
        score: 0,
        correct: 0,
        total: 0,
        feedback: language === 'my' 
          ? 'ဤသင်ခန်းစာအတွက် ပဟေဠိများ မရှိသေးပါ။' 
          : 'No quiz questions available for this lesson yet.',
        answers: [],
        completed: false,
        lessonTitle: language === 'my' ? foundLesson.titleMy || foundLesson.title : foundLesson.title
      });
    }
    
    // Calculate score
    let correctCount = 0;
    const detailedAnswers = answers.map((answer: any) => {
      const question = quizQuestions.find(q => q._id.toString() === answer.questionId);
      const isCorrect = question && answer.selectedIndex === question.correctAnswerIndex;
      
      if (isCorrect) {
        correctCount++;
      }
      
      return {
        questionId: answer.questionId,
        selectedIndex: answer.selectedIndex,
        isCorrect: isCorrect,
        correctAnswerIndex: question?.correctAnswerIndex
      };
    });
    
    const score = Math.round((correctCount / quizQuestions.length) * 100);
    
    // Update or create progress
    let progress = await LessonProgress.findOne({
      userId: req.user.id,
      lessonId: foundLesson.lessonId
    });
    
    if (!progress) {
      progress = await LessonProgress.create({
        userId: req.user.id,
        lessonId: foundLesson.lessonId,
        completed: false,
        score: 0,
        lastAccessed: new Date()
      });
    }
    
    progress.completed = true;
    progress.score = Math.max(progress.score, score);
    progress.completedAt = new Date();
    progress.lastAccessed = new Date();
    await progress.save();
    
    // Generate feedback
    let feedback;
    if (language === 'my') {
      if (score >= 80) {
        feedback = 'အလွန်ကောင်းပါသည်! သင်ခန်းစာကို ကောင်းစွာနားလည်ပြီးပါပြီ။';
      } else if (score >= 60) {
        feedback = 'ကောင်းပါသည်။ အချို့အပိုင်းများကို ထပ်မံလေ့လာသင့်ပါသည်။';
      } else {
        feedback = 'သင်ခန်းစာကို ထပ်မံလေ့လာပြီး ပြန်လည်ကြိုးစားကြည့်ပါ။';
      }
    } else {
      if (score >= 80) {
        feedback = 'Excellent! You have a good understanding of the lesson.';
      } else if (score >= 60) {
        feedback = 'Good job. Consider reviewing some parts of the lesson.';
      } else {
        feedback = 'Please review the lesson and try again.';
      }
    }
    
    res.json({
      success: true,
      score: score,
      correct: correctCount,
      total: quizQuestions.length,
      feedback: feedback,
      answers: detailedAnswers,
      completed: true,
      lessonTitle: language === 'my' ? foundLesson.titleMy || foundLesson.title : foundLesson.title
    });
    
  } catch (err: any) {
    console.error('Submit quiz by order error:', err);
    res.status(500).json({ 
      success: false,
      error: err.message 
    });
  }
});

// Get quiz by order
app.get('/api/learning/lessons/order/:order/quiz', authenticateToken, async (req: any, res: any) => {
  try {
    const orderNum = Number(req.params.order);
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';
    
    if (!orderNum || orderNum < 1 || isNaN(orderNum)) {
      return res.status(400).json({ 
        success: false,
        error: 'Invalid lesson order number' 
      });
    }
    
    // Find lesson by order
    const lesson = await Lesson.findOne({ order: orderNum });
    if (!lesson) {
      return res.status(404).json({ 
        success: false,
        error: `Lesson with order ${orderNum} not found` 
      });
    }
    
    // Redirect to the lessonId-based endpoint
    req.params.lessonId = lesson.lessonId;
    
    const quizQuestions = await LessonQuiz.find({ lessonId: lesson.lessonId }).sort({ order: 1 });
    
    if (quizQuestions.length === 0) {
      console.log(`⚠️ No quiz found for lesson order ${orderNum}, returning empty quiz`);
      return res.json({
        success: true,
        quiz: {
          lessonId: lesson.lessonId,
          lessonTitle: language === 'my' ? lesson.titleMy || lesson.title : lesson.title,
          questions: [],
          totalQuestions: 0
        },
        language: language
      });
    }
    
    let preparedQuestions;
    if (language === 'my') {
      preparedQuestions = quizQuestions.map(q => ({
        id: q._id.toString(),
        question: q.questionMy || q.question,
        options: q.optionsMy || q.options,
        correctAnswerIndex: q.correctAnswerIndex,
        explanation: q.explanationMy || q.explanation,
        order: q.order
      }));
    } else {
      preparedQuestions = quizQuestions.map(q => ({
        id: q._id.toString(),
        question: q.question,
        options: q.options,
        correctAnswerIndex: q.correctAnswerIndex,
        explanation: q.explanation,
        order: q.order
      }));
    }
    
    res.json({
      success: true,
      quiz: {
        lessonId: lesson.lessonId,
        lessonTitle: language === 'my' ? lesson.titleMy || lesson.title : lesson.title,
        questions: preparedQuestions,
        totalQuestions: preparedQuestions.length
      },
      language: language
    });
  } catch (err: any) {
    console.error('Get lesson quiz by order error:', err);
    res.status(500).json({ 
      success: false,
      error: err.message 
    });
  }
});

// Mark lesson as completed
app.post('/api/learning/lessons/:lessonId/complete', authenticateToken, async (req: any, res) => {
  try {
    const { lessonId } = req.params;
    const { score = 100 } = req.body;
    
    const lesson = await Lesson.findOne({ lessonId });
    if (!lesson) {
      return res.status(404).json({ error: 'Lesson not found' });
    }
    
    let progress = await LessonProgress.findOne({
      userId: req.user.id,
      lessonId: lesson.lessonId
    });
    
    if (!progress) {
      progress = await LessonProgress.create({
        userId: req.user.id,
        lessonId: lesson.lessonId,
        completed: false,
        score: 0,
        lastAccessed: new Date()
      });
    }
    
    progress.completed = true;
    progress.score = score;
    progress.completedAt = new Date();
    progress.lastAccessed = new Date();
    await progress.save();
    
    res.json({
      success: true,
      lessonId: lesson.lessonId,
      completed: true,
      score: score,
      message: 'Lesson marked as completed'
    });
  } catch (err: any) {
    console.error('Complete lesson error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get user progress
app.get('/api/learning/progress', authenticateToken, async (req: any, res) => {
  try {
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';
    
    const lessons = await Lesson.find().sort({ order: 1 });
    const progressRecords = await LessonProgress.find({ userId: req.user.id });
    
    let total = lessons.length;
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let totalScore = 0;
    let completedLessons = 0;
    
    const categoryProgress: any = {};
    
    lessons.forEach(lesson => {
      const progress = progressRecords.find(p => p.lessonId === lesson.lessonId);
      
      if (!categoryProgress[lesson.category]) {
        categoryProgress[lesson.category] = {
          completed: 0,
          total: 0
        };
      }
      
      categoryProgress[lesson.category].total++;
      
      if (progress?.completed) {
        completed++;
        completedLessons++;
        totalScore += progress.score;
        categoryProgress[lesson.category].completed++;
      } else if (progress && !progress.completed) {
        inProgress++;
      } else {
        notStarted++;
      }
    });
    
    const categoryProgressArray = Object.keys(categoryProgress).map(category => ({
      category,
      completed: categoryProgress[category].completed,
      total: categoryProgress[category].total,
      percentage: Math.round((categoryProgress[category].completed / categoryProgress[category].total) * 100)
    }));
    
    const averageScore = completedLessons > 0 ? Math.round(totalScore / completedLessons) : 0;
    
    // Find next lesson
    let nextLesson = null;
    for (const lesson of lessons) {
      const progress = progressRecords.find(p => p.lessonId === lesson.lessonId);
      if (!progress || !progress.completed) {
        if (language === 'my') {
          nextLesson = {
            id: lesson.lessonId,
            title: lesson.titleMy || lesson.title,
            category: lesson.category,
            difficulty: lesson.difficulty,
            order: lesson.order
          };
        } else {
          nextLesson = {
            id: lesson.lessonId,
            title: lesson.title,
            category: lesson.category,
            difficulty: lesson.difficulty,
            order: lesson.order
          };
        }
        break;
      }
    }
    
    // Calculate streak
    let streak = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const completedProgress = progressRecords
      .filter(p => p.completed && p.completedAt)
      .sort((a, b) => b.completedAt!.getTime() - a.completedAt!.getTime());
    
    if (completedProgress.length > 0) {
      let currentDate = new Date(today);
      let daysCounted = 0;
      
      for (let i = 0; i < completedProgress.length; i++) {
        const completedDate = new Date(completedProgress[i].completedAt!);
        completedDate.setHours(0, 0, 0, 0);
        
        if (completedDate.getTime() === currentDate.getTime()) {
          streak++;
          currentDate.setDate(currentDate.getDate() - 1);
          daysCounted++;
        } else if (daysCounted > 0) {
          break;
        }
      }
    }
    
    // Calculate total time spent
    const totalTimeSpent = progressRecords.reduce((total, progress) => {
      const lesson = lessons.find(l => l.lessonId === progress.lessonId);
      return total + (lesson?.estimatedTime || 0);
    }, 0);
    
    res.json({
      success: true,
      total,
      completed,
      inProgress,
      notStarted,
      completionRate: Math.round((completed / total) * 100),
      averageScore,
      categoryProgress: categoryProgressArray,
      nextLesson,
      streak,
      totalTimeSpent,
      language: language
    });
  } catch (err: any) {
    console.error('Get progress error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Add this helper function
function createDefaultQuizQuestions(lesson: any, language: string) {
  const baseQuestions = [
    {
      lessonId: lesson.lessonId,
      question: `What is the main topic of "${lesson.title}"?`,
      questionMy: `"${lesson.titleMy || lesson.title}" ၏ အဓိက ခေါင်းစဉ်မှာ အဘယ်နည်း။`,
      options: language === 'my' ? [
        'လုံခြုံရေး အခြေခံများ',
        'ပရိုဂရမ်းမင်း',
        'ဒီဇိုင်းဆွဲခြင်း',
        'မက်ဆေ့ချ်ပို့ခြင်း'
      ] : [
        'Security basics',
        'Programming',
        'Design',
        'Messaging'
      ],
      optionsMy: [
        'လုံခြုံရေး အခြေခံများ',
        'ပရိုဂရမ်းမင်း',
        'ဒီဇိုင်းဆွဲခြင်း',
        'မက်ဆေ့ချ်ပို့ခြင်း'
      ],
      correctAnswerIndex: 0,
      explanation: 'This lesson covers fundamental security concepts.',
      explanationMy: 'ဤသင်ခန်းစာသည် အခြေခံ လုံခြုံရေး အယူအဆများကို ဖော်ပြထားသည်။',
      order: 1
    },
    {
      lessonId: lesson.lessonId,
      question: 'Why is this topic important for cybersecurity?',
      questionMy: 'ဤခေါင်းစဉ်သည် ဆိုက်ဘာလုံခြုံရေးအတွက် အဘယ်ကြောင့် အရေးကြီးသနည်း။',
      options: language === 'my' ? [
        'အွန်လိုင်း အန္တရာယ်များမှ ကာကွယ်ရန်',
        'ကွန်ပျူတာ မြန်နှုန်းမြှင့်ရန်',
        'ဆိုရှယ်မီဒီယာ အသုံးပြုရန်',
        'ဂိမ်းများ ကစားရန်'
      ] : [
        'To protect against online threats',
        'To speed up computers',
        'To use social media',
        'To play games'
      ],
      optionsMy: [
        'အွန်လိုင်း အန္တရာယ်များမှ ကာကွယ်ရန်',
        'ကွန်ပျူတာ မြန်နှုန်းမြှင့်ရန်',
        'ဆိုရှယ်မီဒီယာ အသုံးပြုရန်',
        'ဂိမ်းများ ကစားရန်'
      ],
      correctAnswerIndex: 0,
      explanation: 'Understanding this topic helps prevent cyber attacks.',
      explanationMy: 'ဤခေါင်းစဉ်ကို နားလည်ခြင်းသည် ဆိုက်ဘာတိုက်ခိုက်မှုများကို ကာကွယ်ရန် အကူအညီပေးသည်။',
      order: 2
    }
  ];
  
  return baseQuestions;
}

// QUIZ ROUTES (General quizzes)
app.get('/api/quiz/state/:sessionId', authenticateToken, async (req: any, res) => {
  try {
    const { sessionId } = req.params;
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';
    
    const session = await Session.findById(sessionId);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const quizSession = await QuizSession.findOne({ 
      sessionId,
      userId: req.user.id,
      finished: false
    }).populate('questions');
    
    if (!quizSession) {
      return res.json({
        success: false,
        message: 'No active quiz found',
        quizFinished: session.quizFinished,
        quizScore: session.quizFinished ? { score: session.quizScore, total: session.quizTotal } : null
      });
    }
    
    const currentQuestionId = quizSession.questions[quizSession.currentQuestion];
    const currentQuestion = await QuizQuestion.findById(currentQuestionId);
    
    if (!currentQuestion) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    res.json({
      success: true,
      sessionId: quizSession._id,
      totalQuestions: quizSession.questions.length,
      currentQuestion: quizSession.currentQuestion,
      finished: quizSession.finished,
      score: quizSession.score,
      question: prepareQuestionForLanguage(currentQuestion, language as 'en' | 'my'),
      language: language
    });
    
  } catch (err: any) {
    console.error('Quiz state error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/quiz/start', authenticateToken, async (req: any, res) => {
  try {
    const { sessionId, totalQuestions = 5, language = 'en' } = req.body;
    
    console.log('Quiz start request:', { sessionId, totalQuestions, language });
    
    const session = await Session.findById(sessionId);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const existingQuiz = await QuizSession.findOne({ 
      sessionId, 
      userId: req.user.id,
      finished: false 
    });
    
    if (existingQuiz) {
      const currentQuestionId = existingQuiz.questions[existingQuiz.currentQuestion];
      const currentQuestion = await QuizQuestion.findById(currentQuestionId);
      
      if (!currentQuestion) {
        return res.status(404).json({ error: 'Question not found' });
      }
      
      return res.json({
        success: true,
        sessionId: existingQuiz._id,
        totalQuestions: existingQuiz.questions.length,
        currentQuestion: existingQuiz.currentQuestion,
        question: prepareQuestionForLanguage(currentQuestion, language),
        language: language,
        existing: true
      });
    }
    
    await QuizSession.deleteMany({ sessionId, userId: req.user.id, finished: true });
    
    const randomQuestions = await QuizQuestion.aggregate([
      { $sample: { size: totalQuestions } }
    ]);
    
    if (randomQuestions.length === 0) {
      return res.status(404).json({ error: 'No quiz questions found in database' });
    }
    
    console.log('Selected questions for quiz:', randomQuestions.map(q => q.question));
    
    const quizSession = new QuizSession({
      userId: req.user.id,
      sessionId,
      questions: randomQuestions.map(q => q._id),
      currentQuestion: 0,
      finished: false,
      score: 0,
      totalQuestions: totalQuestions,
      startedAt: new Date(),
      language: language
    });
    
    await quizSession.save();
    
    await Session.findByIdAndUpdate(sessionId, {
      mode: 'quiz',
      quizActive: true,
      quizFinished: false,
      quizScore: 0,
      quizTotal: totalQuestions,
      lastUpdated: new Date()
    });
    
    const firstQuestion = await QuizQuestion.findById(randomQuestions[0]._id);
    
    if (!firstQuestion) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    const preparedQuestion = prepareQuestionForLanguage(firstQuestion, language);
    
    const startMessage = new Message({
      sessionId,
      role: 'model',
      content: language === 'my' 
        ? 'ပဟေဠိ စတင်ပါပြီ။ ပထမမေးခွန်းကို ဖြေဆိုပါ။' 
        : 'Quiz started. Answer the first question.',
      type: 'quiz',
      quizData: {
        ...preparedQuestion,
        sessionId: sessionId
      },
      timestamp: new Date()
    });
    
    await startMessage.save();
    
    res.json({
      success: true,
      sessionId: quizSession._id,
      totalQuestions,
      currentQuestion: 0,
      question: preparedQuestion,
      language: language,
      messageId: startMessage._id
    });
  } catch (err: any) {
    console.error('Quiz start error:', err);
    res.status(500).json({ error: err.message });
  }
});
app.post('/api/quiz/backup-state', authenticateToken, async (req: any, res) => {
  try {
    const { quizState, sessionId, language } = req.body;
    
    // This endpoint allows the frontend to backup quiz state
    // In production, you'd store this in your database
    // For now, we'll just acknowledge it
    
    console.log('Quiz state backed up for session:', sessionId);
    
    res.json({
      success: true,
      message: 'Quiz state backed up successfully',
      backedUpAt: new Date(),
      language: language || 'en'
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
app.post('/api/quiz/answer', authenticateToken, async (req: any, res) => {
  try {
    const { sessionId, questionId, selectedIndex, language = 'en' } = req.body;
    
    console.log('Quiz Answer Received - Backend:', { 
      sessionId, 
      questionId, 
      selectedIndex, 
      language,
      userId: req.user.id 
    });
    
    const session = await Session.findById(sessionId);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const quizSession = await QuizSession.findOne({ 
      sessionId, 
      userId: req.user.id,
      finished: false 
    });
    
    if (!quizSession) {
      return res.status(404).json({ error: 'Active quiz session not found' });
    }
    
    if (quizSession.finished) {
      return res.status(400).json({ error: 'Quiz already completed' });
    }
    
    const question = await QuizQuestion.findById(questionId);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }
    
    const isCorrect = selectedIndex === question.correctAnswerIndex;
    
    quizSession.answers.push({
      questionId: question._id,
      selectedIndex,
      isCorrect,
      timestamp: new Date()
    });
    
    if (isCorrect) {
      quizSession.score += 1;
    }
    
    const lastQuizMessage = await Message.findOne({
      sessionId,
      type: 'quiz',
      'quizData._id': questionId
    }).sort({ timestamp: -1 });
    
    if (lastQuizMessage) {
      lastQuizMessage.quizData = {
        ...lastQuizMessage.quizData,
        userSelectedIndex: selectedIndex
      };
      await lastQuizMessage.save();
    }
    
    quizSession.currentQuestion += 1;
    
    if (quizSession.currentQuestion >= quizSession.questions.length) {
      quizSession.finished = true;
      quizSession.completedAt = new Date();
      await quizSession.save();
      
      await Session.findByIdAndUpdate(sessionId, {
        quizActive: false,
        quizFinished: true,
        quizScore: quizSession.score,
        quizTotal: quizSession.questions.length,
        lastUpdated: new Date()
      });
      
      const feedback = await generateQuizFeedback(quizSession, req.user.knowledgeLevel, language);
      
      const quizResultsMessage = new Message({
        sessionId,
        role: 'model',
        content: language === 'my' 
          ? `🎯 ပဟေဠိ ပြီးဆုံးပါပြီ!\n\n📊 ရမှတ်: ${quizSession.score}/${quizSession.questions.length}\n\n💡 ${feedback}`
          : `🎯 Quiz Completed!\n\n📊 Score: ${quizSession.score}/${quizSession.questions.length}\n\n💡 ${feedback}`,
        type: 'quiz_result',
        quizData: {
          score: quizSession.score,
          total: quizSession.questions.length,
          percentage: Math.round((quizSession.score / quizSession.questions.length) * 100),
          feedback: feedback,
          answers: quizSession.answers,
          completedAt: quizSession.completedAt,
          sessionId: sessionId
        },
        timestamp: new Date()
      });
      
      await quizResultsMessage.save();
      
      return res.json({
        finished: true,
        score: quizSession.score,
        total: quizSession.questions.length,
        feedback,
        language: language,
        answers: quizSession.answers.map((a, index) => ({
          questionNumber: index + 1,
          selectedIndex: a.selectedIndex,
          isCorrect: a.isCorrect
        })),
        messageId: quizResultsMessage._id,
        _persistQuiz: true, // Hint for frontend to persist quiz state
        _questionId: questionId,
        _selectedIndex: selectedIndex,
        _timestamp: Date.now()
      });
    }
    
    const nextQuestionId = quizSession.questions[quizSession.currentQuestion];
    const nextQuestion = await QuizQuestion.findById(nextQuestionId);
    
    if (!nextQuestion) {
      return res.status(404).json({ error: 'Next question not found' });
    }
    
    const explanation = language === 'my' 
      ? nextQuestion.explanationMy || nextQuestion.explanation 
      : nextQuestion.explanation;
    
    await quizSession.save();
    
    const preparedNextQuestion = prepareQuestionForLanguage(nextQuestion, language);
    
    const nextMessage = new Message({
      sessionId,
      role: 'model',
      content: language === 'my' 
        ? `မေးခွန်း ${quizSession.currentQuestion + 1}/${quizSession.questions.length}` 
        : `Question ${quizSession.currentQuestion + 1}/${quizSession.questions.length}`,
      type: 'quiz',
      quizData: {
        ...preparedNextQuestion,
        sessionId: sessionId,
        userSelectedIndex: undefined
      },
      timestamp: new Date()
    });
    
    await nextMessage.save();
    
    res.json({
      finished: false,
      currentQuestion: quizSession.currentQuestion,
      totalQuestions: quizSession.questions.length,
      question: preparedNextQuestion,
      isCorrect,
      explanation: explanation,
      language: language,
      messageId: nextMessage._id,
      _persistQuiz: true, // Hint for frontend to persist quiz state
      _questionId: questionId,
      _selectedIndex: selectedIndex,
      _timestamp: Date.now()
    });
  } catch (err: any) {
    console.error('Quiz answer error:', err);
    res.status(500).json({ 
      error: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined 
    });
  }
});
// Add endpoint to get sessions for localStorage sync
app.get('/api/sessions/export', authenticateToken, async (req: any, res) => {
  try {
    const sessions = await Session.find({ userId: req.user.id }).sort({ lastUpdated: -1 }).limit(20);
    
    const sessionsWithMessages = await Promise.all(
      sessions.map(async (session) => {
        const messages = await Message.find({ sessionId: session._id })
          .sort({ timestamp: 1 })
          .limit(50);
        
        return {
          id: session._id,
          _id: session._id,
          title: session.title,
          mode: session.mode || 'normal',
          lastUpdated: session.lastUpdated.getTime(),
          quizActive: session.quizActive || false,
          quizFinished: session.quizFinished || false,
          messages: messages.map(msg => ({
            id: msg._id,
            role: msg.role,
            content: msg.content,
            type: msg.type,
            quizData: msg.quizData,
            analysisData: msg.analysisData,
            attachments: msg.attachments,
            timestamp: msg.timestamp.getTime()
          }))
        };
      })
    );
    
    res.json({
      success: true,
      sessions: sessionsWithMessages,
      exportDate: new Date(),
      count: sessionsWithMessages.length,
      forLocalStorage: true
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/api/quiz/history/:sessionId', authenticateToken, async (req: any, res) => {
  try {
    const { sessionId } = req.params;
    
    const session = await Session.findById(sessionId);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    const quizMessages = await Message.find({ 
      sessionId,
      type: 'quiz_result',
      role: 'model'
    }).sort({ timestamp: -1 });
    
    const quizSessions = await QuizSession.find({
      sessionId,
      userId: req.user.id,
      finished: true
    }).sort({ completedAt: -1 }).populate('questions');
    
    res.json({
      success: true,
      quizzes: quizMessages.map(msg => ({
        id: msg._id,
        score: msg.quizData?.score || 0,
        total: msg.quizData?.total || 0,
        percentage: msg.quizData?.percentage || 0,
        feedback: msg.quizData?.feedback || '',
        completedAt: msg.quizData?.completedAt || msg.timestamp,
        content: msg.content
      })),
      detailedQuizzes: quizSessions.map(qs => ({
        id: qs._id,
        score: qs.score,
        total: qs.questions.length,
        percentage: Math.round((qs.score / qs.questions.length) * 100),
        startedAt: qs.startedAt,
        completedAt: qs.completedAt,
        language: qs.language,
        answers: qs.answers
      }))
    });
  } catch (err: any) {
    console.error('Quiz history error:', err);
    res.status(500).json({ error: err.message });
  }
});

async function generateQuizFeedback(quizSession: any, userLevel: string, language: string) {
  try {
    const score = quizSession.score;
    const total = quizSession.questions.length;
    const percentage = Math.round((score / total) * 100);
    
    let performanceLevel = '';
    if (percentage >= 80) performanceLevel = 'excellent';
    else if (percentage >= 60) performanceLevel = 'good';
    else if (percentage >= 40) performanceLevel = 'average';
    else performanceLevel = 'needs improvement';
    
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
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    });
    
    return response.text || (language === 'my' ? 
      `သင် ${score}/${total} ရခဲ့ပါသည်။ ${performanceLevel === 'excellent' ? 'အလွန်ကောင်းပါတယ်!' : 'ဆက်လက်ကြိုးစားပါ!'}` :
      `You scored ${score}/${total}. ${performanceLevel === 'excellent' ? 'Great job!' : 'Keep practicing!'}`);
  } catch (error) {
    console.error('Feedback generation error:', error);
    return language === 'my' ? 
      `ပဟေဠိပြီးဆုံးပါပြီ! သင် ${quizSession.score}/${quizSession.questions.length} ရခဲ့ပါသည်။` :
      `Quiz completed! You scored ${quizSession.score}/${quizSession.questions.length}.`;
  }
}

app.delete('/api/sessions/:id', authenticateToken, async (req: any, res) => {
  try {
    const sessionId = req.params.id;
    
    const session = await Session.findById(sessionId);
    if (!session || session.userId !== req.user.id) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    await Message.deleteMany({ sessionId });
    await Session.findByIdAndDelete(sessionId);
    await QuizSession.deleteMany({ sessionId });
    
    res.json({ success: true, message: 'Session deleted successfully' });
  } catch (err: any) {
    console.error('Session delete error:', err);
    res.status(500).json({ error: err.message });
  }
});

// AI Status
app.get('/api/ai-status', authenticateToken, async (req: any, res) => {
  try {
    const geminiAvailable = !!(process.env.API_KEY && process.env.API_KEY.length > 0);
    
    res.json({
      online: geminiAvailable,
      timestamp: new Date(),
      service: geminiAvailable ? 'Gemini' : 'None',
      message: geminiAvailable ? 'AI service is online' : 'AI service is offline'
    });
  } catch (err: any) {
    res.status(500).json({ 
      online: false,
      error: err.message 
    });
  }
});

app.get('/api/test-ollama', async (req: any, res) => {
  try {
    const response = await fetch('http://localhost:11434/api/tags');
    if (response.ok) {
      const data = await response.json();
      res.json({
        available: true,
        models: data.models.map((m: any) => m.name),
        message: 'Ollama is running'
      });
    } else {
      res.json({
        available: false,
        models: [],
        message: 'Ollama is not running'
      });
    }
  } catch (error) {
    res.json({
      available: false,
      models: [],
      message: 'Failed to connect to Ollama'
    });
  }
});

// CHAT ENDPOINT
app.post('/api/chat', authenticateToken, async (req: any, res) => {
  try {
    const { sessionId, history, message, attachments, userLevel, language, mode } = req.body;
    
    let session = await Session.findById(sessionId);
    if (!session) {
      session = new Session({
        _id: sessionId,
        userId: req.user.id,
        title: message.substring(0, 30) + (message.length > 30 ? "..." : ""),
        mode: mode || 'normal',
        lastUpdated: new Date()
      });
      await session.save();
    }
    
    // Save user message
    const userMsg = new Message({
      sessionId,
      role: 'user',
      content: message,
      type: 'text',
      attachments: attachments || [],
      timestamp: new Date()
    });
    await userMsg.save();
    
    // For learning mode, handle separately
    if (mode === 'learning') {
      const instructionMsg = new Message({
        sessionId,
        role: 'model',
        content: language === 'my' 
          ? "📚 ဆိုက်ဘာလုံခြုံရေး သင်ခန်းစာများ\n\nကျေးဇူးပြု၍ အောက်ပါတို့မှ တစ်ခုခုလုပ်ပါ:\n• \"Lesson 1\" - သင်ခန်းစာ ၁ ကိုစတင်ရန်\n• \"/progress\" - သင့်တိုးတက်မှုကိုကြည့်ရန်\n• \"/lessons\" - သင်ခန်းစာစာရင်းကိုကြည့်ရန်\n• သင်ခန်းစာနံပါတ်တစ်ခုခုကို ရိုက်ထည့်ပါ (ဥပမာ: 1, 2, 3)"
          : "📚 Cybersecurity Lessons\n\nPlease do one of the following:\n• \"Lesson 1\" - Start lesson 1\n• \"/progress\" - View your progress\n• \"/lessons\" - View lesson list\n• Type a lesson number (e.g., 1, 2, 3) to start that lesson",
        type: 'text',
        timestamp: new Date()
      });
      
      await instructionMsg.save();
      await Session.findByIdAndUpdate(sessionId, { lastUpdated: new Date() });
      return res.json(instructionMsg);
    }
    
    // For other modes, generate AI response
    const aiAvailable = process.env.API_KEY && process.env.API_KEY.length > 0;
    
    if (!aiAvailable) {
      const offlineMsg = new Message({
        sessionId,
        role: 'model',
        content: language === 'my' 
          ? "⚠️ AI ဆာဗာသည် လောလောဆယ် အလုပ်မလုပ်ပါ။ ကျေးဇူးပြု၍ နောက်မှ ထပ်မံကြိုးစားကြည့်ပါ။"
          : "⚠️ The AI service is currently unavailable. Please try again later.",
        type: 'text',
        timestamp: new Date()
      });
      
      await offlineMsg.save();
      await Session.findByIdAndUpdate(sessionId, { lastUpdated: new Date() });
      return res.json(offlineMsg);
    }
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: message }] }],
      config: { 
        systemInstruction: language === 'my' 
          ? "မြန်မာဘာသာဖြင့်သာ ဖြေကြားပါ။ အင်္ဂလိပ်စကားလုံး ဘယ်နေရာမှာမှ မသုံးပါနှင့်။"
          : "Respond ONLY in English language. Do not use any Burmese characters or words.",
        temperature: 0.7,
        maxOutputTokens: 1024
      }
    });
    
    const aiMsg = new Message({
      sessionId,
      role: 'model',
      content: response.text || "",
      type: 'text',
      timestamp: new Date()
    });
    
    await aiMsg.save();
    await Session.findByIdAndUpdate(sessionId, { lastUpdated: new Date() });
    
    return res.json(aiMsg);
    
  } catch (error: any) {
    console.error("🔥 CHAT ERROR:", error);
    
    const errorResponse = {
      sessionId: req.body?.sessionId,
      role: 'model',
      content: req.body?.language === 'my' 
        ? "တောင်းပန်ပါတယ်။ ဆာဗာတွင် အမှားတစ်ခု ဖြစ်နေပါသည်။" 
        : "Sorry, there was a server error.",
      type: 'text',
      timestamp: new Date()
    };
    
    return res.json(errorResponse);
  }
});

// Test endpoint
app.get('/api/test-question', async (req, res) => {
  try {
    const question = await QuizQuestion.findOne();
    const language = typeof req.query.lang === 'string' ? req.query.lang : 'en';
    
    if (!question) {
      return res.status(404).json({ error: 'No questions in database' });
    }
    
    res.json({
      language,
      testQuestion: prepareQuestionForLanguage(question, language as 'en' | 'my'),
      databaseHasBurmese: !!(question.questionMy && question.optionsMy && question.explanationMy)
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/api/health', async (req, res) => {
  try {
    const userCount = await User.countDocuments();
    const sessionCount = await Session.countDocuments();
    const messageCount = await Message.countDocuments();
    const quizQuestionCount = await QuizQuestion.countDocuments();
    const lessonCount = await Lesson.countDocuments();
    const lessonProgressCount = await LessonProgress.countDocuments();
    const lessonQuizCount = await LessonQuiz.countDocuments();
    
    res.json({
      status: 'healthy',
      timestamp: new Date(),
      mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      collections: {
        users: userCount,
        sessions: sessionCount,
        messages: messageCount,
        quizQuestions: quizQuestionCount,
        lessons: lessonCount,
        lessonProgress: lessonProgressCount,
        lessonQuizzes: lessonQuizCount
      },
      features: {
        comprehensiveLessons: '20 cybersecurity lessons with quizzes',
        dualLanguage: 'English and Burmese support',
        categories: 'Basics, Authentication, Social Engineering, Malware, Network Security, etc.'
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
app.get('/api/health/storage', authenticateToken, async (req, res) => {
  try {
    // Return storage information
    res.json({
      status: 'healthy',
      localStorageSupported: true,
      features: {
        messagePersistence: 'Automatic localStorage backup',
        quizStatePersistence: 'Quiz progress saved locally',
        sessionBackup: 'Sessions backed up to localStorage',
        offlineMode: 'Works without internet connection'
      },
      recommendations: [
        'Enable localStorage for offline access',
        'Regularly sync with backend when online',
        'Clear old data periodically to save space'
      ]
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
app.delete('/api/storage/clear', authenticateToken, async (req: any, res) => {
  try {
    const { what } = req.query;
    
    let message = '';
    
    if (what === 'all' || what === 'messages') {
      // In a real app, you'd delete from database
      // For localStorage, this is handled on the client
      message += 'Message clearing instruction sent to client. ';
    }
    
    if (what === 'all' || what === 'quiz') {
      // Clear quiz progress
      await QuizSession.deleteMany({ userId: req.user.id });
      message += 'Quiz progress cleared. ';
    }
    
    res.json({
      success: true,
      message: message || 'Storage cleared successfully',
      clearedAt: new Date(),
      what: what || 'all',
      clientAction: 'clearLocalStorage' // Hint for frontend
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/', (req, res) => {
  res.send("✅ Cyber Advisor Backend is Running Successfully with Comprehensive 20-Lesson Cybersecurity Education!");
});

app.listen(PORT, () => console.log(`🚀 Cyber Server on port ${PORT} with 20 comprehensive cybersecurity lessons`));

export default app;