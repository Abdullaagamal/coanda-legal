import { supabaseOrigin } from './deletion-config.mjs';

const form = document.querySelector('#deletion-form');
const status = document.querySelector('#request-status');
const app = document.querySelector('#deletion-app');
const email = document.querySelector('#email');
const password = document.querySelector('#password');
const confirm = document.querySelector('#confirm');
const finish = form.querySelector('button[value=finish]');
const ar = document.documentElement.lang === 'ar';
const say = (arabic, english) => { status.textContent = ar ? arabic : english; };
const hint = new URLSearchParams(location.search).get('app');
if (hint === 'academy' || hint === 'swimmer') {
  app.value = hint;
  const alternate = document.querySelector('#alternate-language');
  const url = new URL(alternate.href);
  url.searchParams.set('app', hint);
  alternate.href = url;
}
for (const control of [app, email]) {
  control.addEventListener('input', () => { finish.hidden = true; });
}

if (supabaseOrigin) {
  const origin = new URL(supabaseOrigin);
  const local = location.hostname === '127.0.0.1' && origin.hostname === '127.0.0.1';
  if ((origin.protocol === 'https:' || local) && origin.origin === supabaseOrigin) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const action = event.submitter?.value;
      if (!['request', 'status', 'finish'].includes(action)) return;
      if (action !== 'status' && !confirm.checked) {
        say('أكّد طلب الحذف أولًا.', 'Confirm your deletion request first.');
        confirm.focus();
        return;
      }
      const buttons = Array.from(form.querySelectorAll('button'));
      buttons.forEach((button) => { button.disabled = true; });
      say('جارٍ التحقق…', 'Verifying…');
      try {
        const response = await fetch(new URL('/functions/v1/account-deletion', origin), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({
            app: app.value, action, confirm: confirm.checked,
            email: email.value.trim(), password: password.value,
          }),
        });
        const data = await response.json();
        if (response.status === 401) {
          say('تعذّر التحقق من الحساب. تأكّد من بيانات تسجيل الدخول.', 'We could not verify the account. Check your sign-in details.');
        } else if (response.status === 429 || response.status === 409) {
          say('أعد المحاولة بعد قليل.', 'Try again in a few minutes.');
        } else if (!response.ok) {
          throw new Error('Request unavailable');
        } else if (data.status === 'none') {
          finish.hidden = true;
          say('لا يوجد طلب لهذا الحساب.', 'There is no request for this account.');
        } else if (data.status === 'received') {
          finish.hidden = false;
          say(`تم استلام الطلب وهو قيد الانتظار. الرقم المرجعي ${data.id}`, `Request received and pending. Reference ${data.id}`);
        } else if (data.status === 'review_required') {
          finish.hidden = false;
          const instructions = {
            academy_access: ['أغلق الأكاديمية أو انقل إدارتها.', 'Close the academy or transfer its ownership.'],
            settlement: ['تواصل مع الأكاديمية لتسوية التدريب المتبقي.', 'Contact the academy to settle remaining training coverage.'],
            staff_handover: ['أُخطر مالك الأكاديمية. تبدأ المعالجة الآلية بعد سبعة أيام إذا بقي الطلب معلقًا.', 'The academy owner was notified. Automatic processing starts after seven days if the request is still pending.'],
            storage: ['تحتاج الملفات الشخصية إلى مراجعة. راسل كواندا برقم الطلب.', 'Personal files require review. Email Coanda with your request reference.'],
          }[data.reason] ?? ['الطلب يحتاج إلى مراجعة.', 'Review required.'];
          say(`${instructions[0]} الرقم المرجعي ${data.id}`, `${instructions[1]} Reference ${data.id}`);
        } else if (data.status === 'completed') {
          finish.hidden = true;
          say(`اكتمل حذف الحساب. الرقم المرجعي ${data.id}`, `Account deletion completed. Reference ${data.id}`);
        } else {
          throw new Error('Unknown status');
        }
      } catch {
        say('تعذّر الاتصال بالخدمة. حاول مرة أخرى.', 'The service could not be reached. Try again.');
      } finally {
        password.value = '';
        confirm.checked = false;
        buttons.forEach((button) => { button.disabled = false; });
      }
    });
    say('أدخل بيانات حسابك للتحقق من هويتك.', 'Enter your account details to verify your identity.');
    form.hidden = false;
  }
}
