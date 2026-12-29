import React, { useState, useEffect } from 'react';
import { LessonQuiz as LessonQuizType } from '../types';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

interface LessonQuizViewProps {
  quiz: LessonQuizType;
  language: 'en' | 'my';
  onSubmit: (answers: Array<{questionId: string, selectedIndex: number}>) => void;
  onBack: () => void;
  userAnswers?: Array<{questionId: string, selectedIndex: number, isCorrect?: boolean}>;
  score?: number;
  isSubmitted?: boolean;
  quizResults?: {
    score: number;        // Percentage (0-100)
    correct: number;      // Count of correct answers
    total: number;        // Total questions
    feedback: string;
    answers: Array<{questionId: string, selectedIndex: number, isCorrect: boolean}>;
    completed: boolean;
    lessonTitle: string;
  };
}

export const LessonQuizView: React.FC<LessonQuizViewProps> = ({
  quiz,
  language,
  onSubmit,
  onBack,
  userAnswers = [],
  score = 0,
  isSubmitted = false,
  quizResults = null
}) => {
  // ✅ FIX 1: Calculate totalQuestions from questions length
  const totalQuestions = quiz.questions?.length ?? 0;
  
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Array<{questionId: string, selectedIndex: number}>>([]);
  
  // ✅ FIX 2: Prevent timeLeft being 0 or NaN
  const [timeLeft, setTimeLeft] = useState(
    totalQuestions > 0 ? totalQuestions * 60 : 60 // Default 1 minute if no questions
  );
  
  const [quizFinished, setQuizFinished] = useState(isSubmitted);

  // Initialize answers from props
  useEffect(() => {
    if (userAnswers.length > 0) {
      setAnswers(userAnswers.map(a => ({ questionId: a.questionId, selectedIndex: a.selectedIndex })));
      setQuizFinished(true);
    }
  }, [userAnswers]);

  // Timer for quiz
  useEffect(() => {
    if (quizFinished || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [quizFinished, timeLeft]);

  const handleAnswerSelect = (questionId: string, selectedIndex: number) => {
    if (quizFinished) return;

    const newAnswers = [...answers];
    const existingAnswerIndex = newAnswers.findIndex(a => a.questionId === questionId);
    
    if (existingAnswerIndex >= 0) {
      newAnswers[existingAnswerIndex] = { questionId, selectedIndex };
    } else {
      newAnswers.push({ questionId, selectedIndex });
    }
    
    setAnswers(newAnswers);
  };

  const handleNextQuestion = () => {
    if (currentQuestion < totalQuestions - 1) {
      setCurrentQuestion(prev => prev + 1);
    }
  };

  const handlePrevQuestion = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(prev => prev - 1);
    }
  };

  const handleAutoSubmit = () => {
    if (answers.length > 0) {
      onSubmit(answers);
      setQuizFinished(true);
    }
  };

  const handleSubmitQuiz = () => {
    if (answers.length > 0) {
      onSubmit(answers);
      setQuizFinished(true);
    } else {
      alert(language === 'my' 
        ? 'ကျေးဇူးပြု၍ အနည်းဆုံး မေးခွန်းတစ်ခုကို ဖြေဆိုပါ။' 
        : 'Please answer at least one question before submitting.'
      );
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // ✅ FIX 3: Safe progress calculation
  const calculateProgress = () => {
    const answered = answers.filter(a => a.selectedIndex !== undefined && a.selectedIndex !== null).length;
    
    if (totalQuestions === 0) return 0;
    
    const progress = (answered / totalQuestions) * 100;
    return Math.round(progress);
  };

  const getQuestionStatus = (index: number) => {
    if (index >= totalQuestions) return 'unanswered';
    
    const question = quiz.questions[index];
    const answer = answers.find(a => a.questionId === question.id);
    
    if (!answer) return 'unanswered';
    if (quizFinished && userAnswers.length > 0) {
      const userAnswer = userAnswers.find(a => a.questionId === question.id);
      return userAnswer?.isCorrect ? 'correct' : 'incorrect';
    }
    return 'answered';
  };

  // Translations
  const t = {
    en: {
      lessonQuiz: 'Lesson Quiz',
      back: 'Back to Lesson',
      question: 'Question',
      of: 'of',
      timeLeft: 'Time Left',
      progress: 'Progress',
      unanswered: 'Unanswered',
      answered: 'Answered',
      submit: 'Submit Quiz',
      next: 'Next',
      previous: 'Previous',
      finishQuiz: 'Finish Quiz',
      autoSubmit: 'Time\'s up! Submitting automatically...',
      selectAnswer: 'Select an answer',
      yourAnswer: 'Your Answer',
      correctAnswer: 'Correct Answer',
      explanation: 'Explanation',
      quizResults: 'Quiz Results',
      yourScore: 'Your Score',
      correct: 'Correct',
      wrong: 'Wrong',
      viewResults: 'View Results',
      restartQuiz: 'Restart Quiz',
      completed: 'Completed',
      reviewAnswers: 'Review Answers',
      noQuestions: 'No questions available',
      startQuiz: 'Start Quiz',
      quizEmpty: 'Quiz is empty'
    },
    my: {
      lessonQuiz: 'သင်ခန်းစာ ပဟေဠိ',
      back: 'သင်ခန်းစာသို့ ပြန်သွားရန်',
      question: 'မေးခွန်း',
      of: '/',
      timeLeft: 'ကျန်ရှိသော အချိန်',
      progress: 'တိုးတက်မှု',
      unanswered: 'မဖြေရသေး',
      answered: 'ဖြေပြီး',
      submit: 'ပဟေဠိ တင်သွင်းမည်',
      next: 'နောက်တစ်ခု',
      previous: 'အရင်တစ်ခု',
      finishQuiz: 'ပဟေဠိ ပြီးမည်',
      autoSubmit: 'အချိန်ကုန်သွားပါပြီ! အလိုအလျောက် တင်သွင်းနေသည်...',
      selectAnswer: 'အဖြေတစ်ခု ရွေးပါ',
      yourAnswer: 'သင့်အဖြေ',
      correctAnswer: 'မှန်ကန်သော အဖြေ',
      explanation: 'ရှင်းလင်းချက်',
      quizResults: 'ပဟေဠိ ရလဒ်များ',
      yourScore: 'သင့်ရမှတ်',
      correct: 'မှန်သည်',
      wrong: 'မှားသည်',
      viewResults: 'ရလဒ်များ ကြည့်ရန်',
      restartQuiz: 'ပဟေဠိ ပြန်စရန်',
      completed: 'ပြီးဆုံး',
      reviewAnswers: 'အဖြေများ ပြန်လည်သုံးသပ်ရန်',
      noQuestions: 'မေးခွန်းများ မရှိပါ',
      startQuiz: 'ပဟေဠိ စတင်မည်',
      quizEmpty: 'ပဟေဠိ ဗလာ ဖြစ်နေသည်'
    }
  };

  const translation = t[language];

  // ✅ FIX 4: Safe current question data
  const currentQuestionData = totalQuestions > 0 && currentQuestion < totalQuestions 
    ? quiz.questions[currentQuestion] 
    : null;
  
  const currentAnswer = currentQuestionData ? answers.find(a => a.questionId === currentQuestionData.id) : null;
  const userAnswerData = currentQuestionData ? userAnswers.find(a => a.questionId === currentQuestionData.id) : null;

  // ✅ FIX 5: Get correct values from quizResults if available
  const correctCount = quizResults?.correct ?? 0;
  const percentageScore = quizResults?.score ?? score;
  const displayTotalQuestions = quizResults?.total ?? totalQuestions;
  
  // ✅ FIX 6: Safe chart data for results - use correctCount, not score
  const chartData = displayTotalQuestions > 0 ? [
    { name: translation.correct, value: correctCount, fill: '#10b981' },
    { name: translation.wrong, value: displayTotalQuestions - correctCount, fill: '#ef4444' }
  ] : [
    { name: translation.correct, value: 0, fill: '#10b981' },
    { name: translation.wrong, value: 0, fill: '#ef4444' }
  ];

  // ✅ FIX 7: Handle empty quiz
  if (totalQuestions === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto bg-white dark:bg-cyber-900 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-cyber-700">
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 p-6 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 opacity-10 transform translate-x-8 -translate-y-8">
            <span className="material-icons text-12xl">quiz</span>
          </div>
          
          <div className="relative z-10">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sm opacity-90 hover:opacity-100 transition-opacity mb-6"
            >
              <span className="material-icons text-sm">arrow_back</span>
              {translation.back}
            </button>
            
            <div className="flex flex-col md:flex-row items-start justify-between gap-6">
              <div className="flex-1">
                <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide mb-4 border border-white/10">
                  {translation.lessonQuiz}
                </span>
                <h1 className="text-2xl md:text-3xl font-bold mb-2">{quiz.lessonTitle}</h1>
                <p className="opacity-90">{translation.noQuestions}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-8 text-center">
          <span className="material-icons text-6xl text-amber-400 mb-4">quiz</span>
          <h3 className="text-xl font-bold text-slate-700 dark:text-slate-300 mb-2">
            {translation.quizEmpty}
          </h3>
          <p className="text-slate-500 dark:text-slate-400 mb-6">
            {language === 'my' 
              ? 'ဤသင်ခန်းစာအတွက် ပဟေဠိမေးခွန်းများ မရှိသေးပါ။ နောက်ပိုင်းတွင် ပြန်လာကြည့်ပါ။'
              : 'No quiz questions are available for this lesson yet. Please check back later.'}
          </p>
          
          <button
            onClick={onBack}
            className="px-6 py-3 bg-gradient-to-r from-blue-500 to-cyber-600 hover:from-blue-600 hover:to-cyber-700 text-white font-medium rounded-lg shadow-lg shadow-blue-500/20 transition-all transform hover:-translate-y-0.5 flex items-center gap-2 mx-auto"
          >
            <span className="material-icons">arrow_back</span>
            {translation.back}
          </button>
        </div>
      </div>
    );
  }

  if (quizFinished) {
    return (
      <div className="w-full max-w-4xl mx-auto bg-white dark:bg-cyber-900 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-cyber-700">
        {/* Results Header - ✅ FIXED: Use correctCount, not score */}
        <div className="bg-gradient-to-r from-emerald-500 to-green-600 p-6 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 opacity-10 transform translate-x-8 -translate-y-8">
            <span className="material-icons text-12xl">emoji_events</span>
          </div>
          
          <div className="relative z-10">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sm opacity-90 hover:opacity-100 transition-opacity mb-6"
            >
              <span className="material-icons text-sm">arrow_back</span>
              {translation.back}
            </button>
            
            <div className="flex flex-col md:flex-row items-center justify-between gap-6">
              <div>
                <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide mb-4 border border-white/10">
                  {translation.quizResults}
                </span>
                <h1 className="text-2xl md:text-3xl font-bold mb-2">{quiz.lessonTitle}</h1>
                <p className="opacity-90">{translation.completed}</p>
              </div>
              
              {/* ✅ FIXED: Show correctCount/totalQuestions, not score/totalQuestions */}
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 min-w-[200px] border border-white/20">
                <div className="text-center">
                  <div className="text-4xl md:text-5xl font-bold mb-2">
                    {correctCount}/{displayTotalQuestions}
                  </div>
                  <div className="text-lg font-semibold">
                    {percentageScore}%
                  </div>
                  <div className="text-sm opacity-80 mt-2">{translation.yourScore}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Results Content */}
        <div className="p-6 md:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
            {/* Score Chart */}
            <div className="lg:col-span-1 bg-slate-50 dark:bg-cyber-800 rounded-xl p-6">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-4">
                {translation.yourScore}
              </h3>
              
              {/* ✅ FIX 7: Fixed height for ResponsiveContainer */}
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={70}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip 
                      formatter={(value) => [`${value} ${translation.question.toLowerCase()}`, '']}
                      contentStyle={{ 
                        backgroundColor: '#0f172a', 
                        borderColor: '#334155', 
                        color: '#fff', 
                        borderRadius: '8px' 
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              
              <div className="text-center mt-4">
                <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {percentageScore}%
                </div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  {correctCount} {translation.correct}, {displayTotalQuestions - correctCount} {translation.wrong}
                </div>
              </div>
            </div>

            {/* Question Review */}
            <div className="lg:col-span-2">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-4">
                {translation.reviewAnswers}
              </h3>
              <div className="space-y-4">
                {quiz.questions.map((q, index) => {
                  const userAnswer = userAnswers.find(a => a.questionId === q.id);
                  const isCorrect = userAnswer?.isCorrect;
                  
                  return (
                    <div 
                      key={q.id}
                      className={`p-4 rounded-xl border ${
                        isCorrect 
                          ? 'border-emerald-200 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-900/20' 
                          : 'border-red-200 dark:border-red-700 bg-red-50/50 dark:bg-red-900/20'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {translation.question} {index + 1}
                        </span>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          isCorrect 
                            ? 'bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-400' 
                            : 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400'
                        }`}>
                          {isCorrect ? translation.correct : translation.wrong}
                        </span>
                      </div>
                      
                      <p className="text-slate-700 dark:text-slate-300 mb-3">{q.question}</p>
                      
                      <div className="space-y-2">
                        {userAnswer && (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-500">
                              {translation.yourAnswer}:
                            </span>
                            <span className={`px-3 py-1 rounded text-sm ${
                              isCorrect 
                                ? 'bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-400' 
                                : 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400'
                            }`}>
                              {q.options[userAnswer.selectedIndex]}
                            </span>
                          </div>
                        )}
                        
                        {!isCorrect && (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-500">
                              {translation.correctAnswer}:
                            </span>
                            <span className="px-3 py-1 rounded text-sm bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-400">
                              {q.options[q.correctAnswerIndex]}
                            </span>
                          </div>
                        )}
                        
                        <div className="flex items-start gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                          <span className="text-sm font-medium text-slate-500 mt-0.5">
                            {translation.explanation}:
                          </span>
                          <p className="text-sm text-slate-600 dark:text-slate-400 flex-1">
                            {q.explanation}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3 justify-center pt-6 border-t border-slate-100 dark:border-cyber-800">
            <button
              onClick={onBack}
              className="px-6 py-3 bg-gradient-to-r from-blue-500 to-cyber-600 hover:from-blue-600 hover:to-cyber-700 text-white font-medium rounded-lg shadow-lg shadow-blue-500/20 transition-all transform hover:-translate-y-0.5 flex items-center gap-2"
            >
              <span className="material-icons">arrow_back</span>
              {translation.back}
            </button>
            <button
              onClick={() => {
                setQuizFinished(false);
                setAnswers([]);
                setCurrentQuestion(0);
                setTimeLeft(totalQuestions > 0 ? totalQuestions * 60 : 60);
              }}
              className="px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-medium rounded-lg shadow-lg shadow-amber-500/20 transition-all transform hover:-translate-y-0.5 flex items-center gap-2"
            >
              <span className="material-icons">replay</span>
              {translation.restartQuiz}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active Quiz View
  return (
    <div className="w-full max-w-4xl mx-auto bg-white dark:bg-cyber-900 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-cyber-700">
      {/* Quiz Header */}
      <div className="bg-gradient-to-r from-cyber-500 to-blue-600 p-6 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 opacity-10 transform translate-x-8 -translate-y-8">
          <span className="material-icons text-12xl">quiz</span>
        </div>
        
        <div className="relative z-10">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm opacity-90 hover:opacity-100 transition-opacity mb-6"
          >
            <span className="material-icons text-sm">arrow_back</span>
            {translation.back}
          </button>
          
          <div className="flex flex-col md:flex-row items-start justify-between gap-6">
            <div className="flex-1">
              <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide mb-4 border border-white/10">
                {translation.lessonQuiz}
              </span>
              <h1 className="text-2xl md:text-3xl font-bold mb-2">{quiz.lessonTitle}</h1>
              <p className="opacity-90">
                {translation.question} {currentQuestion + 1} {translation.of} {totalQuestions}
              </p>
            </div>
            
            {/* Timer and Progress */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 min-w-[140px] border border-white/20">
                <div className="text-center">
                  <div className="text-2xl font-bold font-mono mb-1">
                    {formatTime(timeLeft)}
                  </div>
                  <div className="text-xs opacity-80">{translation.timeLeft}</div>
                </div>
              </div>
              
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 min-w-[140px] border border-white/20">
                <div className="text-center">
                  <div className="text-2xl font-bold mb-1">{calculateProgress()}%</div>
                  <div className="text-xs opacity-80">{translation.progress}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quiz Content */}
      <div className="p-6 md:p-8">
        {/* Question Navigation Dots */}
        <div className="flex flex-wrap gap-2 mb-8 justify-center">
          {quiz.questions.map((_, index) => {
            const status = getQuestionStatus(index);
            return (
              <button
                key={index}
                onClick={() => setCurrentQuestion(index)}
                className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                  currentQuestion === index
                    ? 'bg-cyber-500 text-white scale-110'
                    : status === 'answered'
                    ? 'bg-emerald-500 text-white'
                    : status === 'correct'
                    ? 'bg-emerald-500 text-white'
                    : status === 'incorrect'
                    ? 'bg-red-500 text-white'
                    : 'bg-slate-200 dark:bg-cyber-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {index + 1}
              </button>
            );
          })}
        </div>

        {/* Current Question */}
        {currentQuestionData && (
          <div className="mb-8">
            <div className="mb-6">
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-4">
                {currentQuestionData.question}
              </h3>
              <p className="text-slate-600 dark:text-slate-400 mb-6">{translation.selectAnswer}</p>
            </div>
            
            {/* Answer Options */}
            <div className="space-y-3">
              {currentQuestionData.options.map((option, index) => {
                const isSelected = currentAnswer?.selectedIndex === index;
                const isCorrect = userAnswerData?.isCorrect;
                const isUserAnswer = userAnswerData?.selectedIndex === index;
                const isActualCorrect = index === currentQuestionData.correctAnswerIndex;

                let optionClass = "w-full text-left p-4 rounded-xl border-2 transition-all duration-200 flex items-center gap-4 ";
                
                if (quizFinished && userAnswers.length > 0) {
                  if (isActualCorrect) {
                    optionClass += "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 ";
                  } else if (isUserAnswer && !isCorrect) {
                    optionClass += "border-red-500 bg-red-50 dark:bg-red-900/20 ";
                  } else {
                    optionClass += "border-slate-100 dark:border-cyber-700 opacity-50 ";
                  }
                } else {
                  optionClass += isSelected
                    ? "border-cyber-500 bg-cyber-50 dark:bg-cyber-900 shadow-md "
                    : "border-slate-100 dark:border-cyber-700 hover:border-cyber-500 hover:bg-cyber-50 dark:hover:bg-cyber-900 shadow-sm hover:shadow-md ";
                }

                return (
                  <button
                    key={index}
                    onClick={() => handleAnswerSelect(currentQuestionData.id, index)}
                    disabled={quizFinished}
                    className={optionClass}
                  >
                    <div className="flex-shrink-0 w-8 h-8 rounded-full border-2 border-slate-200 dark:border-cyber-700 flex items-center justify-center">
                      {quizFinished && userAnswers.length > 0 ? (
                        isActualCorrect ? (
                          <span className="material-icons text-emerald-500">check_circle</span>
                        ) : isUserAnswer && !isCorrect ? (
                          <span className="material-icons text-red-500">cancel</span>
                        ) : (
                          <span className="text-slate-400">{String.fromCharCode(65 + index)}</span>
                        )
                      ) : isSelected ? (
                        <span className="material-icons text-cyber-500">radio_button_checked</span>
                      ) : (
                        <span className="text-slate-400">{String.fromCharCode(65 + index)}</span>
                      )}
                    </div>
                    <span className={`font-medium text-left flex-1 ${
                      quizFinished && userAnswers.length > 0
                        ? isActualCorrect
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : isUserAnswer && !isCorrect
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                        : isSelected
                        ? 'text-cyber-700 dark:text-cyber-300'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}>
                      {option}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-between pt-6 border-t border-slate-100 dark:border-cyber-800">
          <div className="flex gap-3">
            <button
              onClick={handlePrevQuestion}
              disabled={currentQuestion === 0}
              className="px-5 py-2.5 bg-slate-100 dark:bg-cyber-800 text-slate-700 dark:text-slate-300 font-medium rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-200 dark:hover:bg-cyber-700 transition-colors flex items-center gap-2"
            >
              <span className="material-icons">arrow_back</span>
              {translation.previous}
            </button>
            
            <button
              onClick={handleNextQuestion}
              disabled={currentQuestion === totalQuestions - 1}
              className="px-5 py-2.5 bg-slate-100 dark:bg-cyber-800 text-slate-700 dark:text-slate-300 font-medium rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-200 dark:hover:bg-cyber-700 transition-colors flex items-center gap-2"
            >
              {translation.next}
              <span className="material-icons">arrow_forward</span>
            </button>
          </div>
          
          <button
            onClick={handleSubmitQuiz}
            disabled={answers.length < totalQuestions}
            className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white font-medium rounded-lg shadow-lg shadow-emerald-500/20 transition-all transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <span className="material-icons">send</span>
            {translation.finishQuiz}
          </button>
        </div>
        
        {/* Progress Bar */}
        <div className="mt-6">
          <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400 mb-2">
            <span>{translation.progress}: {calculateProgress()}%</span>
            <span>{answers.length}/{totalQuestions} {translation.answered}</span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-cyber-800 rounded-full h-2">
            <div 
              className="bg-gradient-to-r from-cyber-500 to-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${calculateProgress()}%` }}
            ></div>
          </div>
        </div>
        
        {/* Auto Submit Warning */}
        {timeLeft <= 30 && timeLeft > 0 && (
          <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <span className="material-icons">warning</span>
              <span className="text-sm">{translation.autoSubmit}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};