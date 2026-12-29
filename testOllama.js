// Use import instead of require
import fetch from 'node-fetch';

async function testQwenBurmese() {
  console.log('Testing Qwen Burmese support...');

  const response = await fetch('http://localhost:11434/api/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'qwen2.5:3b',
      prompt: 'မင်္ဂလာပါ။ ဖစ်ရှင်းဆိုတာ ဘာလဲ ရှင်းပြပေးပါ။',
      stream: false,
      options: {
        temperature: 0.7,
        max_tokens: 500
      }
    })
  });

  const data = await response.json();
  console.log('Response:', data.response);
}

testQwenBurmese().catch(console.error);
