import React, { useState, useEffect } from 'react';
import { Lesson } from '../types';
import ReactMarkdown from 'react-markdown';

interface LessonViewProps {
  lesson: Lesson;
  language: 'en' | 'my';
  onTakeQuiz: () => void;
  onMarkComplete: () => void;
  onBack: () => void;
  isCompleted?: boolean;
}

export const LessonView: React.FC<LessonViewProps> = ({
  lesson,
  language,
  onTakeQuiz,
  onMarkComplete,
  onBack,
  isCompleted = false
}) => {
  const [activeTab, setActiveTab] = useState<'content' | 'summary' | 'keypoints'>('content');
  const [timeSpent, setTimeSpent] = useState(0);

  // Timer to track time spent on lesson
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeSpent(prev => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Format time display
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Get translated content
  const getTitle = () => {
    return language === 'my' && lesson.titleMy ? lesson.titleMy : lesson.title;
  };

  const getContent = () => {
    return language === 'my' && lesson.contentMy ? lesson.contentMy : lesson.content;
  };

  const getSummary = () => {
    return language === 'my' && lesson.summaryMy ? lesson.summaryMy : lesson.summary;
  };

  const getKeyPoints = () => {
    if (language === 'my' && lesson.keyPointsMy && lesson.keyPointsMy.length > 0) {
      return lesson.keyPointsMy;
    }
    return lesson.keyPoints || [];
  };

  // Translations
  const t = {
    en: {
      lesson: 'Lesson',
      back: 'Back to Dashboard',
      content: 'Content',
      summary: 'Summary',
      keyPoints: 'Key Points',
      timeSpent: 'Time Spent',
      estimatedTime: 'Estimated Time',
      min: 'min',
      category: 'Category',
      difficulty: 'Difficulty',
      takeQuiz: 'Take Quiz',
      markComplete: 'Mark Complete',
      completed: 'Completed',
      score: 'Score',
      restartLesson: 'Restart Lesson',
      quizAvailable: 'Quiz Available',
      continueLearning: 'Continue Learning',
      congrats: 'Congratulations!',
      lessonCompleted: 'You have completed this lesson.'
    },
    my: {
      lesson: 'သင်ခန်းစာ',
      back: 'ဒိုင်ခွက်သို့ ပြန်သွားရန်',
      content: 'အကြောင်းအရာ',
      summary: 'အတိုချုပ်',
      keyPoints: 'အဓိကအချက်များ',
      timeSpent: 'သုံးခဲ့သော အချိန်',
      estimatedTime: 'ခန့်မှန်းအချိန်',
      min: 'မိနစ်',
      category: 'အမျိုးအစား',
      difficulty: 'အဆင့်',
      takeQuiz: 'ပဟေဠိ ဖြေရန်',
      markComplete: 'ပြီးဆုံးကြောင်း အမှတ်အသား',
      completed: 'ပြီးဆုံး',
      score: 'ရမှတ်',
      restartLesson: 'သင်ခန်းစာ ပြန်စရန်',
      quizAvailable: 'ပဟေဠိ ရနိုင်သည်',
      continueLearning: 'ဆက်လက် သင်ယူရန်',
      congrats: 'ဂုဏ်ယူပါတယ်!',
      lessonCompleted: 'သင်သည် ဤသင်ခန်းစာကို ပြီးဆုံးပြီးပါပြီ။'
    }
  };

  const translation = t[language];

  return (
    <div className="w-full max-w-6xl mx-auto bg-white dark:bg-cyber-900 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-cyber-700">
      {/* Lesson Header */}
      <div className="bg-gradient-to-r from-cyber-500 to-blue-600 p-6 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 opacity-10 transform translate-x-8 -translate-y-8">
          <span className="material-icons text-12xl">school</span>
        </div>
        
        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
            <div className="flex-1">
              <button
                onClick={onBack}
                className="inline-flex items-center gap-2 text-sm opacity-90 hover:opacity-100 transition-opacity mb-4"
              >
                <span className="material-icons text-sm">arrow_back</span>
                {translation.back}
              </button>
              
              <div className="flex items-center gap-3 mb-2">
                <span className="inline-block py-1.5 px-3 rounded-full bg-white/20 backdrop-blur-sm text-xs font-bold tracking-wide border border-white/10">
                  {translation.lesson} {lesson.order}
                </span>
                {isCompleted && (
                  <span className="inline-block py-1.5 px-3 rounded-full bg-emerald-500 text-white text-xs font-bold">
                    <span className="material-icons text-xs mr-1">check_circle</span>
                    {translation.completed}
                  </span>
                )}
              </div>
              
              <h1 className="text-2xl md:text-3xl font-bold mb-3">{getTitle()}</h1>
              
              <div className="flex flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <span className="material-icons text-sm opacity-80">category</span>
                  <span className="text-sm">{lesson.category}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`material-icons text-sm opacity-80 ${
                    lesson.difficulty === 'Beginner' ? 'text-green-300' :
                    lesson.difficulty === 'Intermediate' ? 'text-yellow-300' :
                    'text-red-300'
                  }`}>
                    {lesson.difficulty === 'Beginner' ? 'stairs' :
                     lesson.difficulty === 'Intermediate' ? 'trending_up' :
                     'whatshot'}
                  </span>
                  <span className="text-sm">{lesson.difficulty}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-icons text-sm opacity-80">schedule</span>
                  <span className="text-sm">{lesson.estimatedTime} {translation.min}</span>
                </div>
                {isCompleted && lesson.score > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="material-icons text-sm opacity-80">stars</span>
                    <span className="text-sm">{translation.score}: {lesson.score}%</span>
                  </div>
                )}
              </div>
            </div>
            
            {/* Timer and Progress */}
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 min-w-[180px] border border-white/20">
              <div className="text-center mb-3">
                <div className="text-xs opacity-80 mb-1">{translation.timeSpent}</div>
                <div className="text-xl font-mono font-bold">{formatTime(timeSpent)}</div>
              </div>
              <div className="text-center">
                <div className="text-xs opacity-80 mb-1">{translation.estimatedTime}</div>
                <div className="text-lg font-bold">{lesson.estimatedTime}:00</div>
              </div>
            </div>
          </div>
          
          {/* Navigation Tabs */}
          <div className="flex gap-1 border-b border-white/20">
            <button
              onClick={() => setActiveTab('content')}
              className={`px-4 py-2 text-sm font-medium transition-colors relative ${
                activeTab === 'content' 
                  ? 'text-white' 
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {translation.content}
              {activeTab === 'content' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white"></div>
              )}
            </button>
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-2 text-sm font-medium transition-colors relative ${
                activeTab === 'summary' 
                  ? 'text-white' 
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {translation.summary}
              {activeTab === 'summary' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white"></div>
              )}
            </button>
            <button
              onClick={() => setActiveTab('keypoints')}
              className={`px-4 py-2 text-sm font-medium transition-colors relative ${
                activeTab === 'keypoints' 
                  ? 'text-white' 
                  : 'text-white/70 hover:text-white'
              }`}
            >
              {translation.keyPoints}
              {activeTab === 'keypoints' && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white"></div>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Lesson Content */}
      <div className="p-6 md:p-8 max-h-[calc(100vh-400px)] overflow-y-auto">
        {activeTab === 'content' && (
          <div className="prose prose-lg max-w-none dark:prose-invert">
            <ReactMarkdown
              components={{
                h1: ({node, ...props}) => <h1 className="text-2xl font-bold text-cyber-600 dark:text-cyber-400 mb-4" {...props} />,
                h2: ({node, ...props}) => <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200 mt-6 mb-3" {...props} />,
                h3: ({node, ...props}) => <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300 mt-5 mb-2" {...props} />,
                p: ({node, ...props}) => <p className="mb-4 text-slate-600 dark:text-slate-400 leading-relaxed" {...props} />,
                ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-4 space-y-2" {...props} />,
                ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-4 space-y-2" {...props} />,
                li: ({node, ...props}) => <li className="text-slate-600 dark:text-slate-400" {...props} />,
                strong: ({node, ...props}) => <strong className="font-bold text-cyber-600 dark:text-cyber-400" {...props} />,
                blockquote: ({node, ...props}) => <blockquote className="border-l-4 border-cyber-500 pl-4 italic my-4 text-slate-500 dark:text-slate-400" {...props} />,
                code: ({node, ...props}) => <code className="bg-slate-100 dark:bg-cyber-800 text-slate-800 dark:text-slate-200 px-2 py-1 rounded text-sm font-mono" {...props} />,
                pre: ({node, ...props}) => <pre className="bg-slate-100 dark:bg-cyber-800 p-4 rounded-lg overflow-x-auto my-4" {...props} />
              }}
            >
              {getContent()}
            </ReactMarkdown>
          </div>
        )}

        {activeTab === 'summary' && (
          <div className="bg-gradient-to-r from-blue-50 to-cyber-50 dark:from-blue-900/10 dark:to-cyber-900/10 rounded-xl p-6 border border-blue-100 dark:border-cyber-800">
            <div className="flex items-start gap-4">
              <span className="material-icons text-3xl text-blue-500 dark:text-blue-400 mt-1">summarize</span>
              <div className="flex-1">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-3">
                  {translation.summary}
                </h3>
                <div className="prose prose-blue max-w-none dark:prose-invert">
                  <ReactMarkdown>{getSummary()}</ReactMarkdown>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'keypoints' && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-4">
              {translation.keyPoints}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {getKeyPoints().map((point, index) => (
                <div 
                  key={index}
                  className="bg-gradient-to-r from-slate-50 to-white dark:from-cyber-800 dark:to-cyber-900 p-4 rounded-xl border border-slate-200 dark:border-cyber-700 hover:border-cyber-400 dark:hover:border-cyber-500 transition-colors group"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-r from-cyber-500 to-blue-500 flex items-center justify-center text-white font-bold">
                      {index + 1}
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-slate-100 transition-colors">
                      {point}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="p-6 border-t border-slate-100 dark:border-cyber-800 bg-slate-50/50 dark:bg-black/20">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="flex flex-wrap gap-2">
            {!isCompleted ? (
              <>
                <button
                  onClick={onTakeQuiz}
                  className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white font-medium rounded-lg shadow-lg shadow-emerald-500/20 transition-all transform hover:-translate-y-0.5 flex items-center gap-2"
                >
                  <span className="material-icons">quiz</span>
                  {translation.takeQuiz}
                </button>
                <button
                  onClick={onMarkComplete}
                  className="px-6 py-3 bg-gradient-to-r from-blue-500 to-cyber-600 hover:from-blue-600 hover:to-cyber-700 text-white font-medium rounded-lg shadow-lg shadow-blue-500/20 transition-all transform hover:-translate-y-0.5 flex items-center gap-2"
                >
                  <span className="material-icons">check_circle</span>
                  {translation.markComplete}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={onTakeQuiz}
                  className="px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-medium rounded-lg shadow-lg shadow-amber-500/20 transition-all transform hover:-translate-y-0.5 flex items-center gap-2"
                >
                  <span className="material-icons">replay</span>
                  {translation.restartLesson}
                </button>
                <div className="px-4 py-3 bg-gradient-to-r from-emerald-500 to-green-600 text-white font-medium rounded-lg flex items-center gap-2">
                  <span className="material-icons">emoji_events</span>
                  <div className="text-center">
                    <div className="text-xs opacity-90">{translation.quizAvailable}</div>
                    <div className="text-sm font-bold">{lesson.score}% {translation.score}</div>
                  </div>
                </div>
              </>
            )}
          </div>
          
          {!isCompleted && timeSpent > 0 && (
            <div className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span className="material-icons text-sm">timer</span>
              <span>{formatTime(timeSpent)} / {lesson.estimatedTime}:00</span>
            </div>
          )}
        </div>
        
        {/* Completion Message */}
        {isCompleted && (
          <div className="mt-4 p-4 bg-gradient-to-r from-emerald-500/10 to-green-600/10 border border-emerald-500/20 rounded-xl">
            <div className="flex items-center gap-3">
              <span className="material-icons text-3xl text-emerald-500">celebration</span>
              <div>
                <h4 className="font-bold text-emerald-700 dark:text-emerald-400">{translation.congrats}</h4>
                <p className="text-sm text-emerald-600 dark:text-emerald-300">{translation.lessonCompleted}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};