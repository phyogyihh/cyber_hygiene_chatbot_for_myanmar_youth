import mongoose from 'mongoose';
import dotenv from 'dotenv';

// 🔥 IMPORT MODELS (THIS FIXES THE ERROR)
import './models/Lesson.js';
import './models/LessonQuiz.js';

dotenv.config();

const fixQuizzes = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const Lesson = mongoose.model('Lesson');
    const LessonQuiz = mongoose.model('LessonQuiz');

    const lessons = await Lesson.find().sort({ order: 1 });
    console.log('\n📚 Available Lessons:');
    lessons.forEach(l => {
      console.log(`  - ${l.lessonId}: ${l.title} (Order: ${l.order})`);
    });

    const quizCount = await LessonQuiz.countDocuments();
    console.log(`\n❓ Current Quiz Count: ${quizCount}`);

    const existing = await LessonQuiz.findOne({ lessonId: 'lesson_1' });
    if (!existing) {
      console.log('\n➕ Adding quiz for lesson_1...');
      await LessonQuiz.insertMany([
        {
          lessonId: 'lesson_1',
          order: 1,
          question: 'What does the "C" in CIA triad stand for?',
          questionMy: 'CIA တြိဂံတွင် "C" သည် မည်သည့်အရာကို ကိုယ်စားပြုသနည်း?',
          options: ['Confidentiality', 'Control', 'Connectivity', 'Certification'],
          optionsMy: ['လျှို့ဝှက်ခြင်း', 'ထိန်းချုပ်မှု', 'ချိတ်ဆက်မှု', 'အသိအမှတ်ပြုခြင်း'],
          correctAnswerIndex: 0,
          explanation: 'CIA triad stands for Confidentiality, Integrity, and Availability.',
          explanationMy: 'CIA တြိဂံသည် လျှို့ဝှက်ခြင်း၊ တစ်စိတ်တစ်ပိုင်းနှင့် ရရှိနိုင်မှုကို ကိုယ်စားပြုသည်။'
        }
      ]);
      console.log('✅ Added quiz for lesson_1');
    } else {
      console.log('✅ Quiz already exists for lesson_1');
    }

    const lesson1Quiz = await LessonQuiz.find({ lessonId: 'lesson_1' });
    console.log(`📝 lesson_1 has ${lesson1Quiz.length} quiz questions`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
};

fixQuizzes();
