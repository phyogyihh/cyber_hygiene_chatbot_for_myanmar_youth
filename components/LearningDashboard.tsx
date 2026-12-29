import React from 'react';
import { Lesson, UserProgress } from '../types';

interface LearningDashboardProps {
  lessons: Lesson[];
  userProgress: UserProgress | null;
  language: 'en' | 'my';
  onSelectLesson: (lessonId: string) => void;
  onTakeQuiz: (lessonId: string) => void;
  onMarkComplete: (lessonId: string) => void;
}

const LearningDashboard: React.FC<LearningDashboardProps> = ({
  lessons,
  userProgress,
  language,
  onSelectLesson,
  onTakeQuiz,
  onMarkComplete
}) => {
  const t = {
    en: {
      dashboard: 'Learning Dashboard',
      progress: 'Progress',
      lessons: 'Lessons',
      completed: 'Completed',
      notStarted: 'Not Started',
      startLesson: 'Start Lesson',
      takeQuiz: 'Take Quiz',
      markComplete: 'Mark Complete',
      nextLesson: 'Next Lesson',
      category: 'Category',
      difficulty: 'Difficulty',
      time: 'Estimated Time',
      min: 'min'
    },
    my: {
      dashboard: 'သင်ယူရေး ဒိုင်ခွက်',
      progress: 'တိုးတက်မှု',
      lessons: 'သင်ခန်းစာများ',
      completed: 'ပြီးဆုံး',
      notStarted: 'မစသေး',
      startLesson: 'သင်ခန်းစာ စတင်ရန်',
      takeQuiz: 'ပဟေဠိ ဖြေရန်',
      markComplete: 'ပြီးဆုံးကြောင်း အမှတ်အသား',
      nextLesson: 'နောက်သင်ခန်းစာ',
      category: 'အမျိုးအစား',
      difficulty: 'အဆင့်',
      time: 'ခန့်မှန်းအချိန်',
      min: 'မိနစ်'
    }
  };

  const translation = language === 'my' ? t.my : t.en;

  // Sort lessons by order - FIXED with proper null safety
  const sortedLessons = [...(lessons || [])].sort((a, b) => {
    // Ensure a and b exist
    if (!a || !b) return 0;
    
    const orderA = a.order !== undefined ? a.order : (a.id || 0);
    const orderB = b.order !== undefined ? b.order : (b.id || 0);
    
    // Convert to numbers if possible
    const numA = typeof orderA === 'number' ? orderA : parseInt(String(orderA)) || 0;
    const numB = typeof orderB === 'number' ? orderB : parseInt(String(orderB)) || 0;
    
    return numA - numB;
  });

  // Find next lesson to complete
  const nextLesson = sortedLessons.find(lesson => lesson && !lesson.completed);

 // In LearningDashboard.tsx, update the handleStartLesson function:
const handleStartLesson = (lesson: Lesson) => {
  console.log('Lesson clicked:', lesson);
  
  if (!lesson) {
    console.error('Lesson is undefined');
    alert(language === 'my' 
      ? 'သင်ခန်းစာ မရှိပါ။' 
      : 'Lesson not found.'
    );
    return;
  }
  
  // Get the lesson ID
  const lessonId = lesson.id || lesson.lessonId || (lesson.order ? String(lesson.order) : null);
  
  if (!lessonId) {
    console.error('Invalid lesson ID:', lessonId);
    alert(language === 'my' 
      ? 'သင်ခန်းစာ ID မှားယွင်းနေပါသည်။' 
      : 'Invalid lesson ID.'
    );
    return;
  }
  
  console.log('Starting lesson with ID:', lessonId);
  onSelectLesson(lessonId); // ✅ Pass lessonId as string
};
  const handleTakeQuiz = (lesson: Lesson) => {
    if (!lesson) {
      console.error('Lesson is undefined for quiz');
      return;
    }
    
    const lessonId = lesson.id || lesson.lessonId || (lesson.order ? String(lesson.order) : null);
    
    if (!lessonId) {
      console.error('No valid lesson ID or order for quiz:', lesson);
      alert(language === 'my' 
        ? 'ပဟေဠိအတွက် သင်ခန်းစာ ID မှားယွင်းနေပါသည်။' 
        : 'Invalid lesson ID for quiz.'
      );
      return;
    }
    
    console.log('Taking quiz for lesson:', lessonId);
    onTakeQuiz(lessonId);
  };

  const handleMarkComplete = (lesson: Lesson) => {
    if (!lesson) {
      console.error('Lesson is undefined for completion');
      return;
    }
    
    const lessonId = lesson.id || lesson.lessonId || (lesson.order ? String(lesson.order) : null);
    
    if (!lessonId) {
      console.error('No valid lesson ID or order for completion:', lesson);
      alert(language === 'my' 
        ? 'ပြီးဆုံးကြောင်းအမှတ်အသားအတွက် သင်ခန်းစာ ID မှားယွင်းနေပါသည်။' 
        : 'Invalid lesson ID for completion.'
      );
      return;
    }
    
    console.log('Marking lesson as complete:', lessonId);
    onMarkComplete(lessonId);
  };

  // Get safe lesson display values
  const getLessonTitle = (lesson: Lesson) => {
    if (!lesson) {
      return language === 'my' ? 'အမည်မရှိသင်ခန်းစာ' : 'Untitled Lesson';
    }
    
    if (language === 'my') {
      return lesson.titleMy || lesson.title || 'အမည်မရှိသင်ခန်းစာ';
    }
    return lesson.title || 'Untitled Lesson';
  };

  const getLessonOrder = (lesson: Lesson, index: number) => {
    if (!lesson) return index + 1;
    return lesson.order || index + 1;
  };

  // Filter out any undefined/null lessons
  const validLessons = sortedLessons.filter(lesson => lesson);

  return (
    <div className="w-full max-w-6xl mx-auto p-4">
      {/* Dashboard Header */}
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">
          {translation.dashboard}
        </h2>
        
        {/* Progress Summary */}
        {userProgress && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">{translation.progress}</div>
              <div className="text-2xl font-bold">
                {userProgress.completionRate}%
              </div>
              <div className="text-xs">
                {userProgress.completed}/{userProgress.total} {translation.completed}
              </div>
            </div>
            
            <div className="bg-gradient-to-r from-blue-500 to-cyber-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">{translation.nextLesson}</div>
              <div className="text-lg font-bold truncate">
                {nextLesson ? getLessonTitle(nextLesson).substring(0, 20) + (getLessonTitle(nextLesson).length > 20 ? '...' : '') : 'All completed!'}
              </div>
            </div>
            
            <div className="bg-gradient-to-r from-purple-500 to-pink-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">Streak</div>
              <div className="text-2xl font-bold">{userProgress.streak || 0}</div>
              <div className="text-xs">days</div>
            </div>
            
            <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-xl p-4 text-white">
              <div className="text-sm opacity-90">Avg. Score</div>
              <div className="text-2xl font-bold">{userProgress.averageScore || 0}%</div>
              <div className="text-xs">performance</div>
            </div>
          </div>
        )}
      </div>

      {/* Lessons List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {validLessons.map((lesson, index) => {
          if (!lesson) return null;
          
          const lessonKey = lesson.id || lesson.lessonId || `lesson-${index}`;
          const lessonOrder = getLessonOrder(lesson, index);
          const lessonTitle = getLessonTitle(lesson);
          const lessonCategory = lesson.category || 'General';
          const lessonDifficulty = lesson.difficulty || 'Beginner';
          const lessonEstimatedTime = lesson.estimatedTime || 10;
          const lessonKeyPoints = Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [];
          const isCompleted = lesson.completed || false;
          
          return (
            <div 
              key={lessonKey}
              className={`bg-white dark:bg-cyber-800 rounded-xl shadow-lg border ${
                isCompleted 
                  ? 'border-green-500 dark:border-green-700' 
                  : 'border-slate-200 dark:border-cyber-700'
              } overflow-hidden transition-transform hover:scale-[1.02] hover:shadow-xl`}
            >
              {/* Lesson Header */}
              <div className={`p-4 ${
                isCompleted 
                  ? 'bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/30 dark:to-emerald-900/30' 
                  : 'bg-gradient-to-r from-cyber-50 to-blue-50 dark:from-cyber-900/30 dark:to-blue-900/30'
              }`}>
                <div className="flex justify-between items-start mb-2">
                  <div className="flex-1">
                    <h3 className="font-bold text-lg text-slate-800 dark:text-white">
                      {lessonOrder}. {lessonTitle}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs px-2 py-1 rounded-full bg-slate-100 dark:bg-cyber-700 text-slate-600 dark:text-slate-300">
                        {lessonCategory}
                      </span>
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        lessonDifficulty === 'Beginner' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                        lessonDifficulty === 'Intermediate' ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400' :
                        'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                      }`}>
                        {lessonDifficulty}
                      </span>
                    </div>
                  </div>
                  {isCompleted && (
                    <span className="material-icons text-green-500">check_circle</span>
                  )}
                </div>
                
                <div className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                  {translation.time}: {lessonEstimatedTime} {translation.min}
                </div>
              </div>

              {/* Key Points */}
              <div className="p-4 border-b border-slate-100 dark:border-cyber-700">
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  {language === 'my' ? 'အဓိက အချက်များ' : 'Key Points'}:
                </h4>
                <ul className="space-y-1">
                  {lessonKeyPoints.slice(0, 3).map((point, idx) => (
                    <li key={`point-${lessonKey}-${idx}`} className="text-sm text-slate-600 dark:text-slate-400 flex items-start gap-2">
                      <span className="text-cyber-500 mt-1">•</span>
                      {point}
                    </li>
                  ))}
                  {lessonKeyPoints.length === 0 && (
                    <li className="text-sm text-slate-400 dark:text-slate-500 italic">
                      {language === 'my' ? 'အဓိက အချက်များ မရှိပါ' : 'No key points available'}
                    </li>
                  )}
                </ul>
              </div>

              {/* Actions */}
              <div className="p-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => handleStartLesson(lesson)}
                    className="flex-1 py-2 px-3 bg-cyber-500 hover:bg-cyber-600 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <span className="material-icons text-sm">play_circle</span>
                    {translation.startLesson}
                  </button>
                  
                  {!isCompleted ? (
                    <button
                      onClick={() => handleTakeQuiz(lesson)}
                      className="py-2 px-3 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
                    >
                      <span className="material-icons text-sm">quiz</span>
                      {translation.takeQuiz}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleTakeQuiz(lesson)}
                      className="py-2 px-3 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
                    >
                      <span className="material-icons text-sm">refresh</span>
                      {translation.takeQuiz}
                    </button>
                  )}
                </div>
                
                {!isCompleted && (
                  <button
                    onClick={() => handleMarkComplete(lesson)}
                    className="w-full mt-2 py-2 px-3 bg-slate-100 dark:bg-cyber-700 hover:bg-slate-200 dark:hover:bg-cyber-600 text-slate-600 dark:text-slate-300 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <span className="material-icons text-sm">check</span>
                    {translation.markComplete}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Category Progress */}
      {userProgress?.categoryProgress && userProgress.categoryProgress.length > 0 && (
        <div className="mt-8 p-6 bg-slate-50 dark:bg-cyber-900/50 rounded-xl">
          <h3 className="text-lg font-semibold text-slate-800 dark:text-white mb-4">
            {language === 'my' ? 'အမျိုးအစားအလိုက် တိုးတက်မှု' : 'Progress by Category'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {userProgress.categoryProgress.map((category, index) => (
              <div 
                key={`category-${category.category || 'unknown'}-${index}`}
                className="bg-white dark:bg-cyber-800 rounded-lg p-4 shadow-sm"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {category.category}
                  </span>
                  <span className="text-sm font-bold text-cyber-600 dark:text-cyber-400">
                    {category.percentage}%
                  </span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-cyber-700 rounded-full h-2">
                  <div 
                    className="bg-gradient-to-r from-cyber-500 to-blue-600 h-2 rounded-full"
                    style={{ width: `${category.percentage}%` }}
                  ></div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {category.completed}/{category.total} {translation.completed}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {validLessons.length === 0 && (
        <div className="text-center py-12">
          <span className="material-icons text-6xl text-slate-300 dark:text-slate-600 mb-4">
            school
          </span>
          <p className="text-slate-500 dark:text-slate-400">
            {language === 'my' 
              ? 'သင်ခန်းစာများ မတွေ့သေးပါ။ စာသင်ခန်းများကို စတင်လုပ်ဆောင်နေပါသည်။' 
              : 'No lessons found. Lessons are being prepared.'}
          </p>
        </div>
      )}
    </div>
  );
};

export default LearningDashboard;