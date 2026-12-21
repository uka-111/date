import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { usePersistentState } from './data';
import { createCalendarMarks, createRecordsViewModel, type CalendarMark as ViewCalendarMark, type RecordsViewModel } from './viewModel';
import { useCloudSnapshot } from './cloudBridge';
import type { PhotoRecord } from '../../src/storage/photoRepository';
import { canRespondToInvitation, type InvitationResponse } from '../../src/domain/invitations';
import { getSupabaseBrowserRuntime } from '../../src/lib/supabaseClient';
import { loginErrorMessage } from '../../src/auth/loginErrorMessage';
import type { PartnerId } from '../../src/domain/models';
import { NotificationItems, unreadNotifications } from './NotificationItems';
import { getInvitationPlanBucket, type PlanBucket } from './planGroups';
import { photoOwnerForView, photoStateKey } from './photoView';
import { PhotoViewer } from './PhotoViewer';
import { LoadingPageTransition } from './LoadingPageTransition';

type Scale = 'month' | 'year';
type Page = 'calendar' | 'invite' | 'plans' | 'me';
type DateMark = 'confirmed' | 'pending' | 'him' | 'her' | 'memory' | 'memory-mine' | 'memory-partner';

type CalendarMark = {
  label: string;
  marks: DateMark[];
  primary?: DateMark;
};

type Arrangement = {
  activity: string;
  location: string;
};

type LocalInvitation = {
  id: string;
  date: string;
  time: string;
  activities: string[];
  location: string;
  note: string;
};

type RecordType = 'plans' | 'notes' | 'photos';
type RecordPerson = 'mine' | 'partner';
type RecordTransitionState = {
  from: RecordPerson;
  to: RecordPerson;
  phase: 'exit' | 'enter' | 'settled';
};
type RecordItem = {
  date: string;
  title: string;
  detail?: string;
  status?: string;
  imageUrl?: string;
};
const recordsData: RecordsViewModel = {
  plans: [
    { date: '2026-09-24', title: '去看展览', detail: '晚上 · 地点待补充', status: '已确定' },
    { date: '2026-09-18', title: '周末散步', detail: '下午 · 城市公园', status: '等待确认' },
    { date: '2026-09-09', title: '一起吃晚餐', detail: '晚上 · 小街餐厅', status: '已完成' },
    { date: '2026-08-30', title: '逛独立书店', detail: '下午 · 北街书店', status: '已完成' },
    { date: '2026-08-16', title: '河边野餐', detail: '上午 · 河畔公园', status: '已完成' },
    { date: '2026-07-20', title: '看一场电影', detail: '晚上 · 影院', status: '已完成' },
  ],
  notes: {
    mine: [
      { date: '2026-09-09', title: '今天的晚餐很舒服，回家的路上还在聊下次想一起去哪里。' },
      { date: '2026-09-03', title: '把想一起做的事情写在这里，慢慢安排。' },
      { date: '2026-08-28', title: '平常的一天，因为一起散步变得很特别。' },
    ],
    partner: [
      { date: '2026-09-09', title: '今天的晚餐很舒服，回家的路上还在聊下次想一起去哪里。' },
      { date: '2026-08-21', title: '想把最近的小开心也认真记下来。' },
    ],
  },
  photos: {
    mine: [
      { date: '2026-09-09', title: '晚餐后的夜色' },
      { date: '2026-09-03', title: '路边的小花' },
      { date: '2026-08-30', title: '书店一角' },
      { date: '2026-08-16', title: '河边的午后' },
      { date: '2026-08-02', title: '一起做的早餐' },
      { date: '2026-07-20', title: '电影票根' },
      { date: '2026-07-12', title: '回家路上的天空' },
      { date: '2026-06-28', title: '第一次去的咖啡馆' },
    ],
    partner: [
      { date: '2026-09-09', title: '晚餐的甜点' },
      { date: '2026-08-30', title: '书架上的新书' },
      { date: '2026-08-16', title: '野餐篮' },
    ],
  },
};

const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const upcoming = [
  { date: '9月9日 · 星期三', title: '一起吃晚餐', meta: '晚上 · 已确定', key: '2026-09-09' },
  { date: '9月18日 · 星期五', title: '周末计划等待确认', meta: '需要你处理', key: '2026-09-18' },
  { date: '9月24日 · 星期四', title: '去看展览', meta: '有文字和照片记录', key: '2026-09-24' },
];

const prototypePlanItems = [
  { date: '9月18日 · 星期五 · 晚上', title: '周末计划', meta: '地点还没有填写 · 对方发来的邀请', status: '等待你的回应', tone: 'pending' as const, group: 'mine' as const, key: 'prototype-pending', dateKey: '2026-09-18' },
  { date: '9月9日 · 星期三 · 晚上', title: '一起吃晚餐', meta: '南山书店附近 · 和对方', status: '已确认', tone: 'confirmed' as const, group: 'confirmed' as const, key: 'prototype-confirmed', dateKey: '2026-09-09' },
  { date: '9月24日 · 星期四 · 下午', title: '去看展览', meta: '地点待补充 · 留下了文字和照片', status: '已结束', tone: 'confirmed' as const, group: 'ended' as const, key: 'prototype-ended-memory', dateKey: '2026-09-24' },
  { date: '9月1日 · 星期二 · 下午', title: '咖啡见面', meta: '南山书店附近 · 这次见面已经结束', status: '已结束', tone: 'confirmed' as const, group: 'ended' as const, key: 'prototype-ended', dateKey: '2026-09-01' },
];

// A click restarts its own feedback even while the hover animation is running.
function acknowledgeClick(target: EventTarget) {
  if (!(target instanceof Element) || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;
  const button = target.closest('button:enabled:not([aria-disabled="true"])');
  if (!button || !button.animate) return;
  if (button.matches('[data-nav="invite"], .invite-actions .primary-button')) {
    const envelope = button.querySelector('svg');
    envelope?.getAnimations().find((motion) => motion.id === 'mail-flight')?.cancel();
    envelope?.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-2px, 3px) rotate(-10deg)', offset: .18 },
      { transform: 'translate(15px, -14px) rotate(20deg)', opacity: 0, offset: .46 },
      { transform: 'translate(-9px, 7px) scale(.68)', opacity: 0, offset: .48 },
      { transform: 'none', opacity: 1 },
    ], { id: 'mail-flight', duration: 680, easing: 'ease-in-out' });
    return;
  }
  const ring = button.matches('.notification-button, .day, .date-trigger, .scale-buttons button');
  const arrow = button.matches('.month-title .icon-button, .date-paper header button, .plan-action, .records-date-link');
  const icon = button.matches('.me-stat, .detail-action, .record-action, .nav-item, .records-add');
  if (!ring && !arrow && !icon) return;
  const surface = icon ? button.querySelector('svg') ?? button : button;
  surface.getAnimations().find((motion) => motion.id === 'click-response')?.cancel();
  const offset = button.getAttribute('aria-label') === '上个月' ? '-6px' : '6px';
  const frames = ring ? [
    { boxShadow: '0 0 0 0 rgba(217,103,85,.45)' },
    { boxShadow: '0 0 0 10px rgba(217,103,85,0)' },
  ] : arrow ? [
    { translate: '0' }, { translate: offset, offset: .3 }, { translate: '0' },
  ] : [
    { scale: '1' }, { scale: '.67', offset: .2 }, { scale: '1.18', offset: .55 }, { scale: '1' },
  ];
  surface.animate(frames, { id: 'click-response', duration: ring ? 530 : 420, easing: 'ease-out' });
}

function formatDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatInviteDateTime(date: string, time: string) {
  if (!date) return '未填写';
  const dateObject = new Date(`${date}T00:00:00`);
  const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];
  return `${dateObject.getMonth() + 1}月${dateObject.getDate()}日 · 星期${weekdayNames[dateObject.getDay()]}${time ? ` · ${time}` : ''}`;
}

const periodLabels: Record<string, string> = {
  morning: '上午',
  afternoon: '下午',
  evening: '晚上',
  all_day: '全天',
};

function formatPeriods(periods: string[]) {
  return periods.map((period) => periodLabels[period] ?? period).join('、') || '未填写';
}

function periodFromLabel(label: string) {
  return {
    上午: 'morning',
    下午: 'afternoon',
    晚上: 'evening',
  }[label] as 'morning' | 'afternoon' | 'evening' | undefined;
}

function periodFromTime(time: string) {
  const hour = Number(time.slice(0, 2));
  if (!Number.isFinite(hour)) return undefined;
  if (hour < 12) return 'morning' as const;
  if (hour < 18) return 'afternoon' as const;
  return 'evening' as const;
}

function formatShortDate(date: string, includeTime = false, periods: string[] = []) {
  const dateObject = new Date(`${date}T00:00:00`);
  if (Number.isNaN(dateObject.getTime())) return date;
  const weekdayNames = ['日', '一', '二', '三', '四', '五', '六'];
  return `${dateObject.getMonth() + 1}月${dateObject.getDate()}日 · 星期${weekdayNames[dateObject.getDay()]}${includeTime ? ` · ${formatPeriods(periods)}` : ''}`;
}

function invitationTitle(activity: string[]) {
  return activity.join('、') || '见面安排';
}

function invitationStatusLabel(status: string) {
  return {
    pending: '等待确认',
    adjustment_pending: '等待调整',
    confirmed: '已确定',
    rejected: '已拒绝',
    cancelled: '已取消',
  }[status] ?? status;
}

function getMonthDays(year: number, month: number) {
  const first = new Date(year, month, 1);
  const start = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const previousCount = new Date(year, month, 0).getDate();
  const cellCount = Math.ceil((start + count) / 7) * 7;
  return Array.from({ length: cellCount }, (_, index) => {
    const dayIndex = index - start + 1;
    if (dayIndex < 1) return { day: previousCount + dayIndex, muted: true, date: formatDate(year, month - 1, previousCount + dayIndex) };
    if (dayIndex > count) return { day: dayIndex - count, muted: true, date: formatDate(year, month + 1, dayIndex - count) };
    return { day: dayIndex, muted: false, date: formatDate(year, month, dayIndex) };
  });
}

function Icon({ name }: { name: 'calendar' | 'invite' | 'plans' | 'me' | 'bell' | 'clock' | 'arrow-left' | 'arrow-right' | 'edit' | 'check' | 'photo' }) {
  const paths = {
    calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M7 3.5v3M17 3.5v3M3.5 9h17" /></>,
    invite: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5z" /><path d="m7 8 5 4 5-4" /></>,
    plans: <><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    me: <><circle cx="12" cy="8" r="3" /><path d="M5.5 20a6.5 6.5 0 0 1 13 0" /></>,
    bell: <><path d="M6 10a6 6 0 0 1 12 0c0 6 2 6 2 7H4c0-1 2-1 2-7M10 20h4" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
    'arrow-left': <path d="m14 6-6 6 6 6" />,
    'arrow-right': <path d="m10 6 6 6-6 6" />,
    edit: <><path d="M5 19 6.4 14.2 16.8 3.8a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L9.2 17Z" /><path d="m14.8 5.8 3.4 3.4M5 19h4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    photo: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.3" /><path d="m5.5 16 4.1-4 2.8-2 4.1 3.3" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

type AuthView = 'login' | 'register';
type AuthFlow = 'login' | 'forgot' | 'recovery';
type AuthStartupState = 'auth' | 'workspace';

function hasAuthCallbackInUrl() {
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return query.has('code')
    || query.has('type')
    || query.has('error')
    || query.has('error_description')
    || fragment.has('type')
    || fragment.has('access_token')
    || fragment.has('error')
    || fragment.has('error_description');
}

function clearRememberedLogin() {
  try {
    window.localStorage.removeItem('quietly-kept-remember-login');
    window.localStorage.removeItem('quietly-kept-remembered-email');
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

function EyeIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-5 9.5-5 9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5Z" /><circle cx="12" cy="12" r="2.2" /></svg>;
}

function PasswordField({ id, label, value, onChange, placeholder, autocomplete }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autocomplete: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="auth-input-wrap">
        <input
          className="auth-input auth-password-input"
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autocomplete}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          className="auth-password-toggle"
          type="button"
          aria-label={visible ? '隐藏密码' : '显示密码'}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          <EyeIcon />
        </button>
      </div>
    </>
  );
}

function BrandIllustration({ view }: { view: AuthView }) {
  if (view === 'register') {
    return (
      <div className="auth-illustration auth-memory-illustration" aria-label="两个人共同创建回忆空间的插画">
        <div className="auth-memory-card auth-memory-card-first">
          <strong>我们的小空间</strong>
          <p>给每一个约定留一个位置，也给每一次见面留下一点痕迹。</p>
          <div className="auth-memory-line">一起收藏今天</div>
        </div>
        <div className="auth-memory-card auth-memory-card-second">
          <strong>第一篇记录</strong>
          <p>从一句话、一张照片，或者一个还没实现的约定开始。</p>
          <div className="auth-memory-line mint">准备好了</div>
        </div>
        <div className="auth-note auth-note-date">从今天开始</div>
        <div className="auth-note auth-note-memory">把日子收好</div>
        <div className="auth-heart" aria-hidden="true">♥</div>
      </div>
    );
  }
  return (
    <div className="auth-illustration auth-calendar-illustration" aria-label="两个人共同记录日期与回忆的插画">
      <div className="auth-calendar-card auth-calendar-card-first">
        <div className="auth-calendar-top"><strong>这个月</strong><span>六月</span></div>
        <div className="auth-calendar-grid" aria-hidden="true">
          <i>一</i><i>二</i><i>三</i><i>四</i><i>五</i><i>六</i><i>日</i>
          <i /><i /><i>1</i><i>2</i><i>3</i><i className="marked">4</i><i>5</i>
          <i>6</i><i>7</i><i>8</i><i className="mint-mark">9</i><i>10</i><i>11</i><i>12</i>
          <i>13</i><i>14</i><i>15</i><i>16</i><i>17</i><i>18</i><i className="blue-mark">19</i>
        </div>
      </div>
      <div className="auth-calendar-card auth-calendar-card-second">
        <div className="auth-calendar-top"><strong>我们的记录</strong><span>3 条</span></div>
        <div className="auth-calendar-grid" aria-hidden="true">
          <i>散步</i><i>晚餐</i><i>电影</i><i>生日</i><i className="mint-mark">晴天</i><i>照片</i><i className="marked">约定</i>
        </div>
      </div>
      <div className="auth-connection-line" aria-hidden="true" />
      <div className="auth-note auth-note-date">下个周末见</div>
      <div className="auth-note auth-note-memory">那天的晚霞</div>
      <div className="auth-heart" aria-hidden="true">♥</div>
    </div>
  );
}

function AuthScreen({ view, onViewChange, onLoginSuccess }: {
  view: AuthView;
  onViewChange: (view: AuthView) => void;
  onLoginSuccess: () => void;
}) {
  const [loginValues, setLoginValues] = useState({ email: '', password: '' });
  const [authFlow, setAuthFlow] = useState<AuthFlow>('login');
  const [recoveryValues, setRecoveryValues] = useState({ password: '', confirmation: '' });
  const [rememberLogin, setRememberLogin] = useState(false);
  const [registerValues, setRegisterValues] = useState({ name: '', email: '', password: '', confirmPassword: '', agreement: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [feedbackError, setFeedbackError] = useState(false);
  const [loginPending, setLoginPending] = useState(false);
  const [registerPending, setRegisterPending] = useState(false);
  const [resetPending, setResetPending] = useState(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const passwordRecoveryRef = useRef(false);

  useEffect(() => {
    let unsubscribe: () => void = () => undefined;
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const callbackError = query.get('error_description') ?? fragment.get('error_description');

    if (callbackError) {
      setFeedback('重置链接已失效或已使用，请重新申请。');
      setFeedbackError(true);
    }

    try {
      const { client } = getSupabaseBrowserRuntime();
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY' && session) {
          passwordRecoveryRef.current = true;
          setAuthFlow('recovery');
          setFeedback('');
          setFeedbackError(false);
          if (session.user.email) {
            setLoginValues((current) => ({ ...current, email: session.user.email ?? current.email }));
          }
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();

      const shouldRemember = window.localStorage.getItem('quietly-kept-remember-login') === 'true';
      if (shouldRemember) {
        setRememberLogin(true);
      }
    } catch {
      // Auth actions surface configuration errors when submitted.
    }

    return () => {
      unsubscribe();
    };
  }, []);
  const clearField = (field: string) => {
    setErrors((current) => ({ ...current, [field]: '' }));
    setFeedback('');
    setFeedbackError(false);
  };
  const switchView = (nextView: AuthView) => {
    setAuthFlow('login');
    setErrors({});
    setFeedback('');
    setFeedbackError(false);
    onViewChange(nextView);
    window.scrollTo(0, 0);
  };
  const returnToLogin = () => {
    setAuthFlow('login');
    setErrors({});
    setFeedbackError(false);
    setRecoveryValues({ password: '', confirmation: '' });
    onViewChange('login');
    window.scrollTo(0, 0);
  };
  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!loginValues.email.trim()) nextErrors.email = '请输入邮箱地址';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginValues.email.trim())) nextErrors.email = '请输入有效的邮箱地址';
    if (!loginValues.password) nextErrors.password = '请输入密码';
    setErrors(nextErrors);
    setFeedback('');
    setFeedbackError(false);
    if (Object.keys(nextErrors).length > 0) return;

    setLoginPending(true);
    try {
      const { client } = getSupabaseBrowserRuntime();
      const { error } = await client.auth.signInWithPassword({
        email: loginValues.email.trim(),
        password: loginValues.password,
      });
      if (error) {
        setFeedback(loginErrorMessage(error));
        setFeedbackError(true);
        return;
      }
      if (rememberLogin) {
        window.localStorage.setItem('quietly-kept-remember-login', 'true');
        window.localStorage.removeItem('quietly-kept-remembered-email');
      } else {
        clearRememberedLogin();
      }
      onLoginSuccess();
    } catch (error) {
      setFeedback(loginErrorMessage(error));
      setFeedbackError(true);
    } finally {
      setLoginPending(false);
    }
  };
  const submitRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!registerValues.name.trim()) nextErrors.name = '请输入昵称';
    if (!registerValues.email.trim()) nextErrors.email = '请输入邮箱地址';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerValues.email.trim())) nextErrors.email = '请输入有效的邮箱地址';
    if (registerValues.password.length < 8) nextErrors.password = '密码至少需要 8 位字符';
    if (!registerValues.confirmPassword) nextErrors.confirmPassword = '请再次输入密码';
    else if (registerValues.confirmPassword !== registerValues.password) nextErrors.confirmPassword = '两次输入的密码不一致';
    setErrors(nextErrors);
    if (!registerValues.agreement) {
      setFeedback('请先同意隐私说明与使用说明');
      setFeedbackError(true);
      return;
    }
    setFeedback(nextErrors.name || nextErrors.email || nextErrors.password || nextErrors.confirmPassword ? '' : '');
    setFeedbackError(false);
    if (Object.keys(nextErrors).length > 0) return;

    setRegisterPending(true);
    try {
      const { client } = getSupabaseBrowserRuntime();
      const { data, error } = await client.auth.signUp({
        email: registerValues.email.trim(),
        password: registerValues.password,
        options: {
          data: { name: registerValues.name.trim() },
        },
      });
      if (error) {
        setFeedback(error.message.toLowerCase().includes('already registered') ? '该邮箱已注册' : '注册失败，请检查信息后重试');
        setFeedbackError(true);
        return;
      }
      if (data.session) {
        onLoginSuccess();
      } else {
        setFeedback('注册成功，请查收邮箱完成验证');
        setFeedbackError(false);
      }
    } catch {
      setFeedback('注册失败，请检查信息后重试');
      setFeedbackError(true);
    } finally {
      setRegisterPending(false);
    }
  };
  const submitResetEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = loginValues.email.trim();
    if (!email) {
      setErrors({ email: '请输入邮箱地址' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrors({ email: '请输入有效的邮箱地址' });
      return;
    }

    setErrors({});
    setFeedback('');
    setFeedbackError(false);
    setResetPending(true);
    try {
      const { client } = getSupabaseBrowserRuntime();
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname,
      });
      if (error) throw error;
      setFeedback('如果这个邮箱已注册，重置邮件会很快送达。请查收邮箱。');
    } catch {
      setFeedback('暂时无法发送重置邮件，请稍后重试。');
      setFeedbackError(true);
    } finally {
      setResetPending(false);
    }
  };
  const submitRecoveryPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (recoveryValues.password.length < 8) {
      setFeedback('新密码至少需要 8 位字符。');
      setFeedbackError(true);
      return;
    }
    if (recoveryValues.password !== recoveryValues.confirmation) {
      setFeedback('两次输入的密码不一致。');
      setFeedbackError(true);
      return;
    }

    setFeedback('');
    setFeedbackError(false);
    setRecoveryPending(true);
    try {
      const { client } = getSupabaseBrowserRuntime();
      const { error } = await client.auth.updateUser({ password: recoveryValues.password });
      if (error) throw error;
      passwordRecoveryRef.current = false;
      setLoginValues((current) => ({ ...current, password: '' }));
      setRecoveryValues({ password: '', confirmation: '' });
      setAuthFlow('login');
      onViewChange('login');
      setFeedback('密码已更新，请使用新密码登录。');

      try {
        const { error: signOutError } = await client.auth.signOut({ scope: 'local' });
        if (signOutError) setFeedback('密码已更新，但没有自动退出，请重新打开页面后登录。');
      } catch {
        setFeedback('密码已更新，但没有自动退出，请重新打开页面后登录。');
      }
    } catch {
      setFeedback('未能更新密码，请稍后重试。');
      setFeedbackError(true);
    } finally {
      setRecoveryPending(false);
    }
  };
  const loginUpdate = (key: 'email' | 'password', value: string) => {
    setLoginValues((current) => ({ ...current, [key]: value }));
    clearField(key);
  };
  const registerUpdate = (key: 'name' | 'email' | 'password' | 'confirmPassword', value: string) => {
    setRegisterValues((current) => ({ ...current, [key]: value }));
    clearField(key);
  };
  const activeView = view === 'register' ? 'register' : authFlow;
  const login = activeView === 'login';
  const register = activeView === 'register';
  const forgot = activeView === 'forgot';
  const recovery = activeView === 'recovery';
  const resetFlow = forgot || recovery;
  const brandView: AuthView = register ? 'register' : 'login';
  const formHeading = register ? '创建空间' : forgot ? '找回密码' : recovery ? '设置新密码' : '欢迎回来';
  const formCopy = register
    ? '注册后，开始记录你们的故事'
    : forgot
      ? '填写注册邮箱，我们会发送一封重置邮件。'
      : recovery
        ? '设置一个新密码，重新回到你们的专属空间。'
        : login ? '继续进入你们的专属空间' : '';
  return (
    <main className="auth-page">
      <section className="auth-brand-side" aria-labelledby="auth-brand-heading">
        <div className="auth-brand-content">
          <a className="auth-brand" href="#login" aria-label="留一页给我们">
            <img className="brand-mark-image" src="/assets/brand-mark-warm-v1.png" alt="" />
            <img className="brand-wordmark-image" src="/assets/brand-wordmark-warm-hd.png" alt="" />
          </a>
          <div className="auth-brand-copy">
            <h1 id="auth-brand-heading">{register ? '从这一页，开始记录。' : resetFlow ? '继续记录我们的日子。' : '把今天，留给我们。'}</h1>
            <p>{register ? '创建你们的专属空间，把值得记住的日子慢慢收好。' : resetFlow ? '找回访问方式后，继续记录你们正在一起经历的日子。' : '登录后，继续记录你们正在一起经历的日子。'}</p>
          </div>
          <BrandIllustration view={brandView} />
        </div>
      </section>
      <section className="auth-form-side" aria-labelledby="auth-form-heading">
        <div className={`auth-panel ${register ? 'auth-register-panel' : resetFlow ? 'auth-reset-panel' : 'auth-login-panel'}`}>
          <h2 id="auth-form-heading">{formHeading}</h2>
          <p className="auth-panel-copy">{formCopy}</p>
          {resetFlow && <div className={`auth-reset-progress ${recovery ? 'second-step' : ''}`} aria-label={recovery ? '步骤 2，共 2 步：设置新密码' : '步骤 1，共 2 步：验证邮箱'}>
            <span className="active"><i>1</i><span>验证邮箱</span></span>
            <i className="auth-reset-progress-line" />
            <span className={recovery ? 'active' : ''}><i>2</i><span>设置新密码</span></span>
          </div>}
          {login ? (
            <form className="auth-form" onSubmit={submitLogin} noValidate>
              <div className="auth-field"><label htmlFor="auth-login-email">邮箱</label><input className="auth-input" id="auth-login-email" type="email" autoComplete="email" placeholder="请输入邮箱地址" value={loginValues.email} onChange={(event) => loginUpdate('email', event.target.value)} /><p className="auth-field-error">{errors.email}</p></div>
              <div className="auth-field"><PasswordField id="auth-login-password" label="密码" value={loginValues.password} onChange={(value) => loginUpdate('password', value)} placeholder="请输入密码" autocomplete="current-password" /><p className="auth-field-error">{errors.password}</p></div>
              <div className="auth-form-row"><button className="auth-text-link" type="button" onClick={() => { setErrors({}); setFeedback(''); setFeedbackError(false); setAuthFlow('forgot'); }}>忘记密码？</button></div>
              <label className="auth-remember-option"><input type="checkbox" checked={rememberLogin} onChange={(event) => { setRememberLogin(event.target.checked); if (!event.target.checked) clearRememberedLogin(); }} /><span>保持登录，下次自动进入</span></label>
              <button className="auth-primary-button" type="submit" disabled={loginPending}>{loginPending ? '登录中…' : '登录'}</button>
              <p className={`auth-feedback ${feedbackError ? 'error' : ''}`} role={feedbackError ? 'alert' : 'status'}>{feedback}</p>
            </form>
          ) : register ? (
            <form className="auth-form auth-register-form" onSubmit={submitRegister} noValidate>
              <div className="auth-field"><label htmlFor="auth-register-name">怎么称呼你</label><input className="auth-input" id="auth-register-name" type="text" autoComplete="name" placeholder="请输入昵称" value={registerValues.name} onChange={(event) => registerUpdate('name', event.target.value)} /><p className="auth-field-error">{errors.name}</p></div>
              <div className="auth-field"><label htmlFor="auth-register-email">邮箱</label><input className="auth-input" id="auth-register-email" type="email" autoComplete="email" placeholder="请输入邮箱地址" value={registerValues.email} onChange={(event) => registerUpdate('email', event.target.value)} /><p className="auth-field-error">{errors.email}</p></div>
              <div className="auth-field"><PasswordField id="auth-register-password" label="设置密码" value={registerValues.password} onChange={(value) => registerUpdate('password', value)} placeholder="至少 8 位字符" autocomplete="new-password" /><p className="auth-field-error">{errors.password}</p></div>
              <div className="auth-field"><PasswordField id="auth-register-confirm-password" label="确认密码" value={registerValues.confirmPassword} onChange={(value) => registerUpdate('confirmPassword', value)} placeholder="请再次输入密码" autocomplete="new-password" /><p className="auth-field-error">{errors.confirmPassword}</p></div>
              <label className="auth-agreement"><input type="checkbox" checked={registerValues.agreement} onChange={(event) => { setRegisterValues((current) => ({ ...current, agreement: event.target.checked })); setFeedback(''); setFeedbackError(false); }} /><span>我已阅读并同意<a href="#privacy">隐私说明</a>与<a href="#terms">使用说明</a></span></label>
              <button className="auth-primary-button" type="submit" disabled={registerPending}>{registerPending ? '创建中…' : '创建空间'}</button>
              <p className={`auth-feedback ${feedbackError ? 'error' : ''}`} role={feedbackError ? 'alert' : 'status'}>{feedback}</p>
            </form>
          ) : forgot ? (
            <form className="auth-form auth-reset-form" onSubmit={submitResetEmail} noValidate>
              <div className="auth-field"><label htmlFor="auth-reset-email">注册邮箱</label><input className="auth-input" id="auth-reset-email" type="email" autoComplete="email" placeholder="请输入注册时使用的邮箱" value={loginValues.email} onChange={(event) => loginUpdate('email', event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'auth-reset-email-error' : undefined} /><p className="auth-field-error" id="auth-reset-email-error">{errors.email}</p></div>
              <button className="auth-primary-button" type="submit" disabled={resetPending}>{resetPending ? '正在发送…' : '发送重置邮件'}</button>
              <p className={`auth-feedback ${feedbackError ? 'error' : ''}`} role={feedbackError ? 'alert' : 'status'}>{feedback}</p>
              <button className="auth-reset-back" type="button" onClick={returnToLogin}>返回登录</button>
            </form>
          ) : (
            <form className="auth-form auth-reset-form" onSubmit={submitRecoveryPassword} noValidate>
              <div className="auth-field"><PasswordField id="auth-new-password" label="新密码" value={recoveryValues.password} onChange={(value) => { setRecoveryValues((current) => ({ ...current, password: value })); setFeedback(''); setFeedbackError(false); }} placeholder="至少 8 位字符" autocomplete="new-password" /><p className="auth-field-error">{errors.password}</p></div>
              <div className="auth-field"><PasswordField id="auth-confirm-password" label="确认新密码" value={recoveryValues.confirmation} onChange={(value) => { setRecoveryValues((current) => ({ ...current, confirmation: value })); setFeedback(''); setFeedbackError(false); }} placeholder="请再次输入新密码" autocomplete="new-password" /><p className="auth-field-error">{errors.confirmation}</p></div>
              <button className="auth-primary-button" type="submit" disabled={recoveryPending}>{recoveryPending ? '正在保存…' : '保存新密码'}</button>
              <p className={`auth-feedback ${feedbackError ? 'error' : ''}`} role={feedbackError ? 'alert' : 'status'}>{feedback}</p>
            </form>
          )}
          {login ? <p className="auth-switch-copy">还没有账号？ <button className="auth-text-link" type="button" onClick={() => switchView('register')}>注册</button></p> : register ? <p className="auth-switch-copy">已经有账号？ <button className="auth-text-link" type="button" onClick={() => switchView('login')}>返回登录</button></p> : null}
          {login && <p className="auth-privacy-note">你的记录只属于你们。继续登录即表示同意<a href="#privacy">隐私说明</a>。</p>}
        </div>
      </section>
    </main>
  );
}

type PairingInvite = {
  inviteCode: string;
  expiresAt: string;
};

export function PairingPage({
  justUnpaired,
  onRefresh,
  onSignOut,
}: {
  justUnpaired: boolean;
  onRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [mode, setMode] = useState<'choice' | 'create' | 'join'>('choice');
  const [identity, setIdentity] = useState<PartnerId | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [invite, setInvite] = useState<PairingInvite | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pairingSuccess, setPairingSuccess] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [signOutError, setSignOutError] = useState('');

  const resetToChoice = () => {
    setMode('choice');
    setIdentity(null);
    setInviteCode('');
    setInvite(null);
    setInviteModalOpen(false);
    setCopied(false);
    setError('');
  };

  useEffect(() => {
    if (!inviteModalOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setInviteModalOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [inviteModalOpen]);

  const createInvite = async () => {
    if (!identity) {
      setError('请先选择你的身份');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data, error: rpcError } = await getSupabaseBrowserRuntime().client.rpc(
        'create_pairing_invite',
        { p_identity: identity },
      );
      if (rpcError) throw rpcError;
      const result = data?.[0];
      if (!result) throw new Error('邀请码生成失败');
      setInvite({ inviteCode: result.invite_code, expiresAt: result.expires_at });
      setInviteModalOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '邀请码生成失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const redeemInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedCode = inviteCode.trim().toUpperCase();
    if (!normalizedCode) {
      setError('请输入邀请码');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { error: rpcError } = await getSupabaseBrowserRuntime().client.rpc(
        'redeem_pairing_invite',
        { p_invite_code: normalizedCode },
      );
      if (rpcError) throw rpcError;
      setPairingSuccess(true);
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!reduceMotion) {
        await new Promise((resolve) => window.setTimeout(resolve, 700));
      }
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加入失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const copyInvite = async () => {
    if (!invite) return;
    setError('');
    try {
      await navigator.clipboard.writeText(invite.inviteCode);
      setCopied(true);
    } catch {
      setError('复制失败，请长按邀请码手动复制');
    }
  };

  const runSignOut = async () => {
    setSigningOut(true);
    setSignOutError('');
    try {
      await onSignOut();
    } catch {
      setSignOutError('退出登录失败，请稍后重试');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <main className="pairing-page">
      <section className="pairing-intro">
        <a className="auth-brand pairing-brand" href="#pairing" aria-label="留一页给我们首页">
          <img className="brand-mark-image" src="/assets/brand-mark-warm-v1.png" alt="" />
          <img className="brand-wordmark-image" src="/assets/brand-wordmark-warm-hd.png" alt="" />
        </a>
        <div className="pairing-intro-copy">
          <h1>
            <span className="pairing-title-line">把下一页</span>
            <span className="pairing-title-line pairing-title-line-offset">留给我们</span>
          </h1>
          <p className="pairing-lead">
            {justUnpaired
              ? '历史内容会在重新配对后恢复，也可以从这里开始新的共享空间。'
              : '创建或输入邀请码，开始你们的共享空间。'}
          </p>
        </div>
        <div className={`pairing-visual-stage${pairingSuccess ? ' is-pairing-success' : ''}`}>
          <img
            className="pairing-scene-image"
            src="/assets/pairing-seaside-scene.png"
            alt="日漫风格的教室里，两个人隔着课桌递交邀请卡，窗外是海与蓝天。"
          />
          <svg className="pairing-connection-flash" viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path d="M 615 706 L 810 672" pathLength="1" />
          </svg>
        </div>
      </section>

      <section className="pairing-panel" aria-labelledby="pairing-title">
        <div className="pairing-card">
          <div className="pairing-card-heading">
            {mode !== 'choice' && !invite && (
              <button type="button" className="pairing-back" aria-label="返回" title="返回" onClick={resetToChoice}>
                <span aria-hidden="true">‹</span>
              </button>
            )}
            <h2 id="pairing-title">
              {mode === 'choice' ? '选择一种配对方式' : mode === 'create' ? '创建邀请码' : '输入邀请码'}
            </h2>
          </div>

          {justUnpaired && mode === 'choice' && (
            <p className="pairing-notice" role="status">已取消配对，共享内容仍然保留。</p>
          )}

          {invite ? (
            <section className="pairing-waiting-card" aria-labelledby="pairing-waiting-title">
              <div>
                <p className="pairing-waiting-kicker">邀请码已生成</p>
                <h3 id="pairing-waiting-title">等待对方加入</h3>
                <code>{invite.inviteCode}</code>
              </div>
              <div className="pairing-waiting-actions">
                <button type="button" className="pairing-primary-button" onClick={() => setInviteModalOpen(true)}>查看邀请码</button>
                <button type="button" className="pairing-secondary-button" disabled={loading} onClick={() => void onRefresh()}>
                  {loading ? '正在刷新...' : '刷新配对状态'}
                </button>
                <button type="button" className="pairing-secondary-button pairing-change-route" onClick={() => { setInvite(null); setMode('join'); }}>
                  改为输入邀请码
                </button>
              </div>
            </section>
          ) : mode === 'choice' ? (
            <div className="pairing-choice-grid">
              <button type="button" className="pairing-choice" onClick={() => setMode('create')}>
                <strong>创建共享空间</strong>
                <span>生成邀请码，邀请对方加入</span>
              </button>
              <button type="button" className="pairing-choice pairing-choice-secondary" onClick={() => setMode('join')}>
                <strong>输入邀请码</strong>
                <span>加入对方的共享空间</span>
              </button>
            </div>
          ) : mode === 'create' ? (
            <section className="pairing-form-section" aria-label="选择你的身份">
              <p className="pairing-helper">请选择你在共享空间中的身份。</p>
              <div className="pairing-identity-grid" role="group" aria-label="选择身份">
                <button type="button" aria-pressed={identity === 'him'} onClick={() => setIdentity('him')}>我是他</button>
                <button type="button" aria-pressed={identity === 'her'} onClick={() => setIdentity('her')}>我是她</button>
              </div>
              <button type="button" className="pairing-primary-button" disabled={loading} onClick={() => void createInvite()}>
                {loading ? '正在生成...' : '生成邀请码'}
              </button>
            </section>
          ) : (
            <form className="pairing-form-section" onSubmit={(event) => void redeemInvite(event)}>
              <label htmlFor="pairing-invite-code">邀请码</label>
              <input
                id="pairing-invite-code"
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value)}
                autoComplete="off"
                placeholder="输入 12 位邀请码"
                required
              />
              <p className="pairing-helper">邀请码只会使用一次，配对成功后会失效。</p>
              <button type="submit" className="pairing-primary-button" disabled={loading}>
                {loading ? '正在加入...' : '加入空间'}
              </button>
            </form>
          )}

          {error && <p className="pairing-error" role="alert">{error}</p>}
          {signOutError && <p className="pairing-error" role="alert">{signOutError}</p>}
          <button className="pairing-signout" type="button" disabled={signingOut} onClick={() => void runSignOut()}>
            {signingOut ? '正在退出...' : '退出账号'}
          </button>
        </div>
      </section>
      {invite && inviteModalOpen && (
        <div className="pairing-modal-backdrop" role="presentation" onMouseDown={() => setInviteModalOpen(false)}>
          <section
            className="pairing-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pairing-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button className="pairing-modal-close" type="button" aria-label="关闭邀请码" onClick={() => setInviteModalOpen(false)}>×</button>
            <h2 id="pairing-modal-title">邀请对方加入</h2>
            <code>{invite.inviteCode}</code>
            <button type="button" className="pairing-primary-button" onClick={() => void copyInvite()}>
              {copied ? '已复制' : '复制邀请码'}
            </button>
            <small>邀请码 7 天有效，使用后失效。到期时间：{new Date(invite.expiresAt).toLocaleString('zh-CN')}</small>
            {copied && <p className="pairing-copy-feedback" role="status">邀请码已经复制，可以发给对方了。</p>}
          </section>
        </div>
      )}
    </main>
  );
}

function WorkspaceApp({ onSignOut, onSessionMissing }: {
  onSignOut: () => Promise<void>;
  onSessionMissing: () => void;
}) {
  const { state: cloud, refresh: refreshCloud } = useCloudSnapshot();
  const [justUnpaired, setJustUnpaired] = useState(false);
  const [entryTransition, setEntryTransition] = useState<'initial' | 'return' | null>('initial');

  useEffect(() => {
    if (cloud.status === 'signed_out') onSessionMissing();
  }, [cloud.status, onSessionMissing]);

  if (cloud.status === 'loading' || cloud.status === 'signed_out') {
    return <LoadingPageTransition ready={false} />;
  }
  if (cloud.status === 'unavailable') return <main className="session-state"><div className="session-state-content"><p role="alert">暂时无法加载共享空间，请稍后重试。</p><button className="pairing-primary-button" type="button" onClick={() => void refreshCloud()}>重试</button></div></main>;
  if (cloud.status === 'unpaired') {
    return <PairingPage justUnpaired={justUnpaired} onRefresh={refreshCloud} onSignOut={onSignOut} />;
  }

  return (
    <>
      <PairedWorkspaceApp
        cloud={cloud}
        refreshCloud={refreshCloud}
        covered={entryTransition !== null}
        onReturnToLoading={() => setEntryTransition('return')}
        onSignOut={onSignOut}
        onUnpaired={() => setJustUnpaired(true)}
      />
      {entryTransition && <LoadingPageTransition ready reverse={entryTransition === 'return'} onComplete={() => setEntryTransition(null)} />}
    </>
  );
}

function WorkspaceLoadingShell() {
  return (
    <div className="app-shell workspace-loading-shell" aria-busy="true">
      <aside className="sidebar" aria-hidden="true">
        <a className="brand" href="#calendar" tabIndex={-1}><img className="brand-mark-image" src="/assets/brand-mark-warm-v1.png" alt="" /><img className="brand-wordmark-image" src="/assets/brand-wordmark-warm-hd.png" alt="" /></a>
        <nav className="sidebar-nav">
          {['日历', '邀请', '安排', '我的'].map((label, index) => <span className={`nav-item${index === 0 ? ' active' : ''}`} key={label}><i className="workspace-loading-nav-icon" />{label}</span>)}
        </nav>
        <p className="sidebar-note">把时间留给我们，也把已经发生的好事留在这里。</p>
      </aside>
      <div className="main-area">
        <header className="topbar" aria-hidden="true">
          <a className="mobile-brand brand" href="#calendar" tabIndex={-1}><img className="mobile-brand-mark" src="/assets/mobile-brand-mark-warm-v1.png" alt="" /><img className="mobile-brand-wordmark" src="/assets/brand-wordmark-warm-hd.png" alt="" /></a>
          <span className="workspace-loading-notice" />
        </header>
        <main className="workspace" id="calendar" aria-label="共享空间" aria-busy="true">
          <header className="workspace-heading calendar-heading">
            <div className="type-lockup">
              <p className="calendar-kicker type-lockup-support">你们的共享空间</p>
              <h1 className="type-lockup-title calendar-wordmark">把时间留给我们</h1>
              <p className="workspace-copy type-lockup-copy calendar-copy">一起安排下一次见面，也记下已经发生的好事。</p>
            </div>
            <span className="workspace-loading-status" aria-hidden="true" />
          </header>
          <div className="workspace-grid workspace-loading-grid" aria-hidden="true">
            <section className="calendar-section workspace-loading-calendar">
              <div className="workspace-loading-toolbar"><span /><i /><span /></div>
              <div className="workspace-loading-legend"><i /><i /><i /><i /></div>
              <div className="workspace-loading-days">{Array.from({ length: 42 }, (_, index) => <i key={index} />)}</div>
            </section>
            <aside className="upcoming-section workspace-loading-upcoming">
              <i /><span /><span /><span /><span />
            </aside>
          </div>
        </main>
      </div>
      <span className="visually-hidden" role="status">正在载入共享空间</span>
    </div>
  );
}

function PairedWorkspaceApp({
  cloud,
  refreshCloud,
  covered,
  onReturnToLoading,
  onSignOut,
  onUnpaired,
}: {
  cloud: Extract<ReturnType<typeof useCloudSnapshot>['state'], { status: 'ready' }>;
  covered: boolean;
  onReturnToLoading: () => void;
  refreshCloud: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUnpaired: () => void;
}) {
  const [scale, setScale] = usePersistentState<Scale>('calendar-scale', 'month');
  const [page, setPage] = useState<Page>('calendar');
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const upcomingListRef = useRef<HTMLDivElement | null>(null);
  const upcomingScrollTrackRef = useRef<HTMLDivElement | null>(null);
  const upcomingScrollThumbRef = useRef<HTMLSpanElement | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [anchor, setAnchor] = useState(() => new Date(2026, 8, 1));
  const [selectedDate, setSelectedDate] = useState('2026-09-09');
  const [noticeOpen, setNoticeOpen] = useState(false);
  const notificationButtonRef = useRef<HTMLButtonElement | null>(null);
  const [detailState, setDetailState] = useState<'closed' | 'open' | 'closing'>('closed');
  const detailPanel = useRef<HTMLElement>(null);
  const [monthDirection, setMonthDirection] = useState<'previous' | 'next' | 'expand' | 'enter' | undefined>('enter');
  useEffect(() => {
    if (detailState !== 'closing') return;
    // Wait for the actual transition, including a shortened reversal or no motion.
    const transitions = detailPanel.current?.getAnimations?.() ?? [];
    let cancelled = false;
    Promise.allSettled(transitions.map((animation) => animation.finished)).then(() => {
      if (!cancelled) setDetailState('closed');
    });
    return () => { cancelled = true; };
  }, [detailState]);
  const [recordView, setRecordView] = useState<'mine' | 'partner'>('mine');
  const [recordViewDirection, setRecordViewDirection] = useState<'next' | 'previous'>('next');
  const [recordTransition, setRecordTransition] = useState<RecordTransitionState | null>(null);
  useEffect(() => {
    if (!recordTransition) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phaseDuration = recordTransition.phase === 'exit'
      ? 280
      : recordTransition.phase === 'enter'
        ? 900
        : 64;
    const timer = window.setTimeout(() => {
      setRecordTransition((current) => {
        if (!current || current !== recordTransition) return current;
        if (current.phase === 'exit') return { ...current, phase: 'enter' };
        if (current.phase === 'enter') return { ...current, phase: 'settled' };
        return null;
      });
    }, reducedMotion ? 0 : phaseDuration);
    return () => window.clearTimeout(timer);
  }, [recordTransition]);
  const canEditRecords = recordView === 'mine';
  const changeRecordView = (nextView: 'mine' | 'partner') => {
    if (nextView === recordView || recordTransition) return;
    const previousView = recordView;
    setRecordViewDirection(nextView === 'partner' ? 'next' : 'previous');
    setRecordTransition({ from: previousView, to: nextView, phase: 'exit' });
    setRecordView(nextView);
    setNoteEditorOpen(false);
    setPhotoEditorOpen(false);
    setPhotoDraft([]);
    setPhotoFiles([]);
    setPhotoFeedback('');
  };
  const [availability, setAvailability] = useState<string[]>([]);
  const [availabilityByDate, setAvailabilityByDate] = usePersistentState<Record<string, string>>('availability', {});
  const [availabilityEditorOpen, setAvailabilityEditorOpen] = useState(false);
  const [availabilityFeedback, setAvailabilityFeedback] = useState('');
  const [responseFeedback, setResponseFeedback] = useState('');
  const [arrangementEditorOpen, setArrangementEditorOpen] = useState(false);
  const [arrangementDraft, setArrangementDraft] = useState<Arrangement>({ activity: '', location: '' });
  const [arrangements, setArrangements] = usePersistentState<Record<string, Arrangement>>('arrangements', {});
  const [arrangementFeedback, setArrangementFeedback] = useState('');
  const [localInvitations, setLocalInvitations] = usePersistentState<LocalInvitation[]>('local-invitations', []);
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [notes, setNotes] = usePersistentState<Record<string, string>>('notes', {});
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<string[]>([]);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoFeedback, setPhotoFeedback] = useState('');
  const [photos, setPhotos] = usePersistentState<Record<string, string[]>>('photos', {});
  const [cloudPhotosByDate, setCloudPhotosByDate] = useState<Record<string, string[]>>({});
  const [cloudPhotoRecordsByDate, setCloudPhotoRecordsByDate] = useState<Record<string, PhotoRecord[]>>({});
  const [cloudPhotoRecords, setCloudPhotoRecords] = useState<PhotoRecord[]>([]);
  const [cloudPhotosLoaded, setCloudPhotosLoaded] = useState<Record<string, boolean>>({});
  const [detailPhotoPreview, setDetailPhotoPreview] = useState<string | null>(null);
  const [noticePreferences, setNoticePreferences] = usePersistentState('notice-preferences', { invite: true, changes: true });
  const [inviteSubmitted, setInviteSubmitted] = usePersistentState('invite-submitted', false);
  const [inviteDraft, setInviteDraft] = usePersistentState('invite-draft', { date: '', time: '', activities: [] as string[], otherActivity: '', location: '', note: '' });
  const [inviteFeedback, setInviteFeedback] = useState('');
  const cloudRepository = cloud.status === 'ready' ? cloud.repository : undefined;
  const displayName = cloud.status === 'ready' ? cloud.displayName : '我';
  const email = cloud.status === 'ready' ? cloud.email : '';
  const partnerName = cloud.status === 'ready' ? cloud.partnerName : '对方';
  const hydratedViewPreference = useRef<string | null>(null);
  useEffect(() => {
    if (cloud.status !== 'ready' || hydratedViewPreference.current === cloud.identity) return;
    hydratedViewPreference.current = cloud.identity;
    setScale(cloud.snapshot.viewPreference === 'month' ? 'month' : 'year');
  }, [cloud, setScale]);
  const changeScale = (nextScale: Scale) => {
    if (scale === nextScale) return;
    if (nextScale === 'month') document.querySelector('.calendar-toolbar')?.scrollIntoView?.({ block: 'nearest' });
    setMonthDirection(nextScale === 'month' ? 'expand' : undefined);
    setScale(nextScale);
    if (cloudRepository) {
      void cloudRepository.saveViewPreference(nextScale).catch(() => undefined);
    }
  };
  const cloudAvailability = useMemo(() => {
    if (cloud.status !== 'ready') return {};
    return cloud.snapshot.availability
      .filter((item) => item.ownerId === cloud.identity)
      .reduce<Record<string, string>>((result, item) => {
        result[item.date] = item.periods.map((period) => ({ morning: '上午', afternoon: '下午', evening: '晚上', all_day: '全天' }[period] ?? period)).join('、');
        return result;
      }, {});
  }, [cloud]);
  const cloudNotes = useMemo(() => {
    if (cloud.status !== 'ready') return {};
    return cloud.snapshot.dailyNotes
      .filter((item) => item.ownerId === cloud.identity)
      .reduce<Record<string, string>>((result, item) => {
        result[item.date] = item.body || item.title;
        return result;
      }, {});
  }, [cloud]);
  const mergedAvailability = useMemo(() => ({ ...cloudAvailability, ...availabilityByDate }), [availabilityByDate, cloudAvailability]);
  const mergedNotes = useMemo(() => ({ ...cloudNotes, ...notes }), [cloudNotes, notes]);
  const cloudInvitations = useMemo(() => cloud.status === 'ready' ? cloud.snapshot.invitations : [], [cloud]);
  const hasUnread = cloud.status === 'ready' && unreadNotifications({
    notifications: cloud.snapshot.notifications, invitations: cloudInvitations, actorId: cloud.identity,
  }).length > 0;
  const localOnlyInvitations = useMemo(
    () => localInvitations.filter((item) => !cloudInvitations.some((invitation) => invitation.date === item.date)),
    [cloudInvitations, localInvitations],
  );
  const cloudRecords = useMemo<RecordsViewModel>(() => {
    if (cloud.status !== 'ready') return recordsData;
    const plans = cloudInvitations.map((item) => ({
      date: item.date,
      title: invitationTitle(item.activity),
      detail: formatPeriods(item.periods),
      status: invitationStatusLabel(item.status),
    }));
    const mine = cloud.snapshot.dailyNotes.filter((item) => item.ownerId === cloud.identity).map((item) => ({ date: item.date, title: item.body || item.title }));
    const partner = cloud.snapshot.dailyNotes.filter((item) => item.ownerId !== cloud.identity).map((item) => ({ date: item.date, title: item.body || item.title }));
    const cloudPhotos = cloudPhotoRecords;
    const minePhotos = cloudPhotos.filter((item) => item.ownerId === cloud.identity).map((item, index) => ({ date: item.date, title: item.title || `当天照片 ${index + 1}`, imageUrl: item.url ?? item.thumbnailUrl }));
    const partnerPhotos = cloudPhotos.filter((item) => item.ownerId !== cloud.identity).map((item, index) => ({ date: item.date, title: item.title || `当天照片 ${index + 1}`, imageUrl: item.url ?? item.thumbnailUrl }));
    return {
      plans,
      notes: { mine, partner },
      photos: { mine: minePhotos, partner: partnerPhotos },
    };
  }, [cloud, cloudInvitations, cloudPhotoRecords]);
  const viewMarks = useMemo(() => {
    const memories = {
      mine: { notes: mergedNotes, photos: { ...photos } },
      partner: { notes: {} as Record<string, string>, photos: {} as Record<string, string[]> },
    };
    if (cloud.status === 'ready') {
      cloud.snapshot.dailyNotes.forEach((note) => {
        if (note.ownerId !== cloud.identity && (note.body || note.title).trim()) {
          memories.partner.notes[note.date] = note.body || note.title;
        }
      });
      cloudPhotoRecords.forEach((photo) => {
        const owner = photo.ownerId === cloud.identity ? memories.mine : memories.partner;
        owner.photos[photo.date] ??= [];
        owner.photos[photo.date].push(photo.id);
      });
    }
    const result = createCalendarMarks({}, mergedAvailability, memories);
    cloudInvitations.forEach((item) => {
      const primary: DateMark | undefined = item.status === 'confirmed'
        ? 'confirmed'
        : item.status === 'pending' || item.status === 'adjustment_pending' ? 'pending' : undefined;
      result[item.date] = {
        ...result[item.date],
        label: `${invitationTitle(item.activity)} · ${invitationStatusLabel(item.status)}`,
        marks: primary
          ? Array.from(new Set([...(result[item.date]?.marks ?? []), primary]))
          : result[item.date]?.marks ?? [],
        primary,
      };
    });
    localOnlyInvitations.forEach((item) => {
      const current = result[item.date];
      result[item.date] = {
        ...current,
        label: [current?.label, `${invitationTitle(item.activities)} · 等待确认`].filter(Boolean).join(' · '),
        marks: Array.from(new Set([...(current?.marks ?? []), 'pending' as const])),
        primary: current?.primary ?? 'pending',
      };
    });
    return result;
  }, [cloud, cloudInvitations, cloudPhotoRecords, localOnlyInvitations, mergedAvailability, mergedNotes, photos]);
  const liveUpcoming = useMemo(() => cloudInvitations
    .filter((item) => item.status !== 'rejected' && item.status !== 'cancelled')
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => ({
      date: formatShortDate(item.date),
      title: invitationTitle(item.activity),
      meta: `${formatPeriods(item.periods)} · ${invitationStatusLabel(item.status)}`,
      key: item.id,
      dateKey: item.date,
    })), [cloudInvitations]);
  const localUpcoming = useMemo(() => localOnlyInvitations
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => ({
      date: formatShortDate(item.date),
      title: invitationTitle(item.activities),
      meta: `${item.time} · 等待确认`,
      key: item.id,
      dateKey: item.date,
    })), [localOnlyInvitations]);
  useEffect(() => {
    const list = upcomingListRef.current;
    const track = upcomingScrollTrackRef.current;
    const thumb = upcomingScrollThumbRef.current;
    if (!list || !track || !thumb) return;
    const updateUpcomingScrollThumb = () => {
      const maxScroll = list.scrollHeight - list.clientHeight;
      const trackHeight = track.clientHeight;
      const hidden = maxScroll <= 0 || window.innerWidth < 681;
      track.hidden = hidden;
      if (hidden || trackHeight <= 0 || list.scrollHeight <= 0) return;
      const thumbHeight = Math.max(24, trackHeight * list.clientHeight / list.scrollHeight);
      const thumbTravel = trackHeight - thumbHeight;
      const thumbOffset = maxScroll > 0 ? list.scrollTop / maxScroll * thumbTravel : 0;
      thumb.style.height = `${thumbHeight}px`;
      thumb.style.transform = `translateY(${thumbOffset}px)`;
    };
    list.addEventListener('scroll', updateUpcomingScrollThumb, { passive: true });
    window.addEventListener('resize', updateUpcomingScrollThumb);
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateUpcomingScrollThumb);
    resizeObserver?.observe(list);
    resizeObserver?.observe(track);
    updateUpcomingScrollThumb();
    return () => {
      list.removeEventListener('scroll', updateUpcomingScrollThumb);
      window.removeEventListener('resize', updateUpcomingScrollThumb);
      resizeObserver?.disconnect();
    };
  }, [cloud.status, localUpcoming, liveUpcoming, page, upcomingOpen]);
  const planItems = useMemo(() => {
    const actorId = cloud.status === 'ready' ? cloud.identity : 'him';
    const today = formatDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    return [
      ...cloudInvitations.flatMap((item) => {
        const group = getInvitationPlanBucket(item, actorId, today);
        return group ? [{
          date: formatShortDate(item.date, true, item.periods),
          title: invitationTitle(item.activity),
          meta: item.note || '地点待补充',
          status: item.status === 'confirmed' ? '已确认' : group === 'mine' ? '等待你的回应' : '等待对方回应',
          tone: item.status === 'confirmed' ? 'confirmed' as const : 'pending' as const,
          group,
          key: item.id,
          dateKey: item.date,
        }] : [];
      }),
      ...localOnlyInvitations.map((item) => ({
        date: formatShortDate(item.date, true, [periodFromTime(item.time) ?? '']),
        title: invitationTitle(item.activities),
        meta: item.location || '地点待补充',
        status: '等待对方回应',
        tone: 'pending' as const,
        group: 'partner' as const,
        key: item.id,
        dateKey: item.date,
      })),
    ];
  }, [cloud, cloudInvitations, localOnlyInvitations]);
  const displayedPlanItems = useMemo(
    () => planItems.length > 0 || cloud.status === 'ready' ? planItems : prototypePlanItems,
    [cloud.status, planItems],
  );
  const viewRecords = useMemo(() => createRecordsViewModel(cloudRecords, arrangements, notes, photos), [arrangements, cloudRecords, notes, photos]);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const now = new Date();
  const todayDate = formatDate(now.getFullYear(), now.getMonth(), now.getDate());
  const days = useMemo(() => getMonthDays(year, month), [year, month]);
  useEffect(() => {
    if (upcomingListRef.current) upcomingListRef.current.scrollTop = 0;
  }, [year, month]);
  const displayedUpcoming = useMemo(() => {
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    return [
      ...(cloud.status === 'ready' ? liveUpcoming : upcoming.map((item) => ({ ...item, dateKey: item.key }))),
      ...localUpcoming,
    ]
      .filter((item) => item.dateKey.startsWith(`${monthKey}-`))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [cloud.status, liveUpcoming, localUpcoming, month, year]);

  const moveMonth = (offset: number) => {
    setMonthDirection(offset < 0 ? 'previous' : 'next');
    setAnchor((value) => new Date(value.getFullYear(), value.getMonth() + offset, 1));
  };
  const selectedDetail = {
    status: '还没有安排',
    title: '这一天还没有安排',
    mineTime: '未填写',
    partnerTime: '未填写',
    activity: '尚未创建安排',
    location: '未填写',
    note: '',
    partnerNote: '',
    photos: [],
  };
  const selectedInvitation = cloudInvitations.find((item) => item.date === selectedDate);
  const selectedLocalInvitation = localOnlyInvitations.find((item) => item.date === selectedDate);
  const canRespondToSelectedInvitation = cloud.status === 'ready'
    && selectedInvitation !== undefined
    && canRespondToInvitation(selectedInvitation, cloud.identity);
  const selectedPartnerAvailability = cloud.status === 'ready'
    ? cloud.snapshot.availability.find((item) => item.date === selectedDate && item.ownerId !== cloud.identity)
    : undefined;
  const selectedArrangement = arrangements[selectedDate] ?? {
    activity: selectedInvitation
      ? invitationTitle(selectedInvitation.activity)
      : selectedLocalInvitation
        ? invitationTitle(selectedLocalInvitation.activities)
        : selectedDetail.activity,
    location: selectedLocalInvitation?.location || selectedDetail.location,
  };
  const selectedAvailability = mergedAvailability[selectedDate] ?? selectedDetail.mineTime;
  const selectedNote = mergedNotes[selectedDate] ?? selectedDetail.note;
  const selectedPartnerNote = cloud.status === 'ready'
    ? cloud.snapshot.dailyNotes.find((item) => item.date === selectedDate && item.ownerId !== cloud.identity)?.body
    : selectedDetail.partnerNote;
  const selectedPhotosForView = (view: RecordPerson) => {
    const stateKey = cloud.status === 'ready'
      ? photoStateKey(selectedDate, cloud.identity, view)
      : selectedDate;
    return cloud.status === 'ready'
      ? cloudPhotosLoaded[stateKey]
        ? cloudPhotosByDate[stateKey] ?? []
        : []
      : photos[selectedDate] ?? selectedDetail.photos ?? [];
  };
  const selectedPhotoKey = cloud.status === 'ready'
    ? photoStateKey(selectedDate, cloud.identity, recordView)
    : selectedDate;
  const selectedPhotos = selectedPhotosForView(recordView);
  const isPhotoUrl = (photo: string) => /^(blob:|data:image\/|https?:\/\/)/i.test(photo.trim());
  const selectedDateObject = new Date(`${selectedDate}T00:00:00`);
  const selectedDateLabel = `${selectedDateObject.getMonth() + 1}月${selectedDateObject.getDate()}日 · 星期${['日', '一', '二', '三', '四', '五', '六'][selectedDateObject.getDay()]}`;

  useEffect(() => {
    if (cloud.status !== 'ready' || !cloud.photoRepository.listAll) {
      setCloudPhotoRecords([]);
      return;
    }
    let active = true;
    void cloud.photoRepository.listAll().then((items) => {
      if (active) setCloudPhotoRecords(items);
    }).catch(() => {
      if (active) setCloudPhotoRecords([]);
    });
    return () => { active = false; };
  }, [cloud]);

  useEffect(() => {
    if (cloud.status !== 'ready') return;
    let active = true;
    const ownerId = photoOwnerForView(cloud.identity, recordView);
    const stateKey = photoStateKey(selectedDate, cloud.identity, recordView);
    setCloudPhotosLoaded((value) => ({ ...value, [stateKey]: false }));
    void cloud.photoRepository.list(selectedDate, ownerId).then((items) => {
      if (!active) return;
      setCloudPhotoRecordsByDate((value) => ({ ...value, [stateKey]: items }));
      setCloudPhotosByDate((value) => ({
        ...value,
        [stateKey]: items.map((item) => item.url ?? item.thumbnailUrl ?? item.title).filter(Boolean),
      }));
      setCloudPhotosLoaded((value) => ({ ...value, [stateKey]: true }));
    }).catch(() => {
      if (active) setPhotoFeedback('照片暂时无法读取，请稍后重试');
    });
    return () => { active = false; };
  }, [cloud, recordView, selectedDate]);

  const detailOrigin = useRef<CSSProperties>({});
  const openDetail = (date: string, source?: HTMLElement, view: 'mine' | 'partner' = 'mine') => {
    const rect = source?.getBoundingClientRect();
    detailOrigin.current = rect ? {
      '--source-x': `${rect.left + rect.width / 2}px`,
      '--source-y': `${rect.top + rect.height / 2}px`,
    } as CSSProperties : {};
    setSelectedDate(date);
    setRecordTransition(null);
    setRecordView(view);
    setRecordViewDirection(view === 'partner' ? 'next' : 'previous');
    setAvailability([]);
    setAvailabilityEditorOpen(false);
    setAvailabilityFeedback('');
    setResponseFeedback('');
    setArrangementEditorOpen(false);
    setArrangementFeedback('');
    setNoteEditorOpen(false);
    setNoteDraft(mergedNotes[date] ?? '');
    setPhotoEditorOpen(false);
    setPhotoDraft([]);
    setPhotoFiles([]);
    setPhotoFeedback('');
    setDetailPhotoPreview(null);
    setDetailState('open');
  };
  const closeDetail = () => setDetailState('closing');
  useEffect(() => {
    if (detailState === 'closed' || detailPhotoPreview) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      setDetailState('closing');
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [detailState, detailPhotoPreview]);
  const respondToSelectedInvitation = async (response: InvitationResponse) => {
    const accepted = response.type === 'confirm' || response.type === 'accept-adjustment';
    if (!selectedInvitation) {
      setResponseFeedback(accepted
        ? '已接受安排，之后还可以继续调整。'
        : '已保留这份邀请，你可以稍后再决定。');
      return;
    }
    if (!cloudRepository) {
      setResponseFeedback(response.type === 'confirm' || response.type === 'accept-adjustment'
        ? '已接受安排，之后还可以继续调整。'
        : '已保留这份邀请，你可以稍后再决定。');
      return;
    }
    try {
      await cloudRepository.respondToInvitation(selectedInvitation.id, response);
      await refreshCloud();
      setResponseFeedback(response.type === 'confirm' || response.type === 'accept-adjustment'
        ? '已接受安排，之后还可以继续调整。'
        : '已完成处理');
    } catch (error) {
      setResponseFeedback(error instanceof Error ? error.message : '邀请处理失败，请稍后重试');
    }
  };
  const openNotification = async (notificationId: string, date: string) => {
    openDetail(date);
    setNoticeOpen(false);
    if (cloudRepository) {
      try {
        await cloudRepository.markNotificationRead(notificationId);
        await refreshCloud();
      } catch {
        // Read-state sync is best effort after opening the related date.
      }
    }
  };
  const savePhotos = async () => {
      if (!canEditRecords) return;
      if (photoFiles.length === 0) return;
      setPhotoFeedback('');
      if (cloud.status === 'ready') {
        try {
          const stateKey = photoStateKey(selectedDate, cloud.identity, recordView);
          const uploaded: PhotoRecord[] = [];
          for (const file of photoFiles) {
            uploaded.push(await cloud.photoRepository.add({
              date: selectedDate,
              blob: file,
              fileName: file.name,
              title: file.name,
            }));
          }
          setCloudPhotosByDate((value) => ({
            ...value,
            [stateKey]: [
              ...(value[stateKey] ?? selectedPhotos),
              ...uploaded.map((item) => item.url ?? item.thumbnailUrl).filter((url): url is string => Boolean(url)),
            ],
          }));
          setCloudPhotoRecordsByDate((value) => ({
            ...value,
            [stateKey]: [...(value[stateKey] ?? []), ...uploaded],
          }));
          setCloudPhotosLoaded((value) => ({ ...value, [stateKey]: true }));
          setPhotoEditorOpen(false);
          setPhotoDraft([]);
          setPhotoFiles([]);
        } catch (error) {
          setPhotoFeedback(error instanceof Error ? error.message : '照片上传失败，请重试');
        }
        return;
      }
      setPhotos((value) => ({
        ...value,
        [selectedDate]: [...(value[selectedDate] ?? selectedPhotos), ...photoDraft],
      }));
      setPhotoEditorOpen(false);
      setPhotoDraft([]);
      setPhotoFiles([]);
    };
  const removePhoto = async (photo: string) => {
    if (!canEditRecords) return;
    if (!window.confirm('确定删除这张照片吗？')) return;
    if (cloud.status === 'ready') {
      const stateKey = photoStateKey(selectedDate, cloud.identity, recordView);
      const record = (cloudPhotoRecordsByDate[stateKey] ?? []).find((item) => (item.url ?? item.thumbnailUrl ?? item.title) === photo);
      if (!record) return;
      try {
        await cloud.photoRepository.delete(record.id);
        setCloudPhotoRecordsByDate((value) => ({ ...value, [stateKey]: (value[stateKey] ?? []).filter((item) => item.id !== record.id) }));
        setCloudPhotosByDate((value) => ({ ...value, [stateKey]: (value[stateKey] ?? []).filter((item) => item !== photo) }));
      } catch (error) {
        setPhotoFeedback(error instanceof Error ? error.message : '照片删除失败，请重试');
      }
      return;
    }
    setPhotos((value) => ({ ...value, [selectedDate]: (value[selectedDate] ?? selectedPhotos).filter((item) => item !== photo) }));
  };
  const goTo = (nextPage: Page) => {
    if (page !== nextPage) setMonthDirection(nextPage === 'calendar' ? 'enter' : undefined);
    if (page !== nextPage) window.scrollTo({ top: 0, behavior: 'instant' });
    setPage(nextPage);
    setDetailState('closed');
    setNoticeOpen(false);
  };
  const submitInvite = async () => {
    setInviteFeedback('');
    const period = periodFromTime(inviteDraft.time);
    const activities = inviteDraft.activities
      .map((activity) => activity === '其他' ? inviteDraft.otherActivity.trim() : activity)
      .filter(Boolean);
    if (!inviteDraft.date || !period || activities.length === 0) {
      setInviteFeedback('请填写日期、时间并至少选择一项活动。');
      return;
    }
    if (!cloudRepository) {
      setLocalInvitations((items) => [...items, { ...inviteDraft, id: crypto.randomUUID() }]);
      setInviteSubmitted(true);
      return;
    }
    try {
      await cloudRepository.createInvitation({
        date: inviteDraft.date,
        periods: [period],
        activities,
        note: inviteDraft.note.trim(),
      });
      await refreshCloud();
      setInviteSubmitted(true);
    } catch {
      setInviteFeedback('云端保存失败，请检查网络后重试。');
    }
  };

  const recordTransitionViews: RecordPerson[] = recordTransition?.phase === 'exit'
    ? [recordTransition.from, recordTransition.to]
    : [recordView];
  const renderRecordLayers = (renderLayer: (view: RecordPerson) => ReactNode) => (
    <div className="record-transition-stage" data-direction={recordViewDirection} data-phase={recordTransition?.phase ?? 'idle'}>
      {recordTransitionViews.map((view) => {
        const isOutgoing = recordTransition?.phase === 'exit' && view === recordTransition.from;
        const isIncoming = recordTransition?.to === view;
        const layerState = isOutgoing
          ? 'is-exiting'
          : isIncoming
            ? recordTransition?.phase === 'enter'
              ? 'is-entering'
              : recordTransition?.phase === 'settled'
                ? 'is-settled'
                : 'is-waiting'
            : '';
        return (
          <div
            className={`record-transition-layer ${layerState}`}
            key={view}
            aria-hidden={Boolean(recordTransition) && !isIncoming}
          >
            {renderLayer(view)}
          </div>
        );
      })}
    </div>
  );
  const renderNoteLayer = (view: RecordPerson) => {
    const note = view === 'mine' ? selectedNote : selectedPartnerNote;
    return (
      <>
        <p className="note-preview" data-direction={recordTransition ? recordViewDirection : undefined} aria-live={view === recordView ? 'polite' : undefined}>
          {note ?? (view === 'mine' ? '还没有添加文字记录' : '对方还没有添加文字记录')}
        </p>
        {view === 'mine' && (
          <>
            <button className="record-action" type="button" aria-expanded={noteEditorOpen} onClick={() => {
              setNoteEditorOpen((value) => !value);
              setNoteDraft(selectedNote ?? '');
            }}><Icon name="edit" /><span>{noteEditorOpen ? '收起编辑' : '添加文字记录'}</span></button>
            {noteEditorOpen && (
              <form className="record-editor" onSubmit={async (event) => {
                event.preventDefault();
                const body = noteDraft.trim() || '还没有添加文字记录';
                setNotes((value) => ({ ...value, [selectedDate]: body }));
                setNoteEditorOpen(false);
                if (cloudRepository) {
                  const operation = noteDraft.trim()
                    ? cloudRepository.saveDailyNote({ date: selectedDate, title: '文字记录', body })
                    : cloudRepository.deleteDailyNote(selectedDate);
                  try {
                    await operation;
                    await refreshCloud();
                  } catch {
                    setResponseFeedback('文字记录已保存在本地，但云端同步失败，请稍后重试');
                  }
                }
              }}>
                <div className="record-editor-meta"><p className="record-editor-hint">写下今天想留下的话</p><span className="record-editor-count">{noteDraft.length}/500</span></div>
                <textarea value={noteDraft} maxLength={500} placeholder="例如：今天见面很开心，想把这份心情留在这里" onChange={(event) => setNoteDraft(event.target.value)} />
                <div className="record-editor-actions"><button type="button" onClick={() => setNoteEditorOpen(false)}>取消</button><button type="submit">保存记录</button></div>
              </form>
            )}
          </>
        )}
      </>
    );
  };
  const renderPhotoLayer = (view: RecordPerson) => {
    const photosForView = selectedPhotosForView(view);
    return (
      <>
        <div className="detail-photo-content" data-direction={recordTransition ? recordViewDirection : undefined}>
          {photosForView.length > 0 ? <div className="detail-photo-list" data-direction={recordTransition ? recordViewDirection : undefined}>{photosForView.map((photo, photoIndex) => <figure className="detail-photo-item" key={photo} style={{ '--record-delay': `${Math.min(photoIndex, 5) * 48}ms` } as CSSProperties}>
            {isPhotoUrl(photo)
              ? <button className="detail-photo-open" type="button" onClick={() => setDetailPhotoPreview(photo)}><img src={photo} alt="当天照片预览" loading="lazy" decoding="async" /></button>
              : <span>{photo}</span>}
            {view === 'mine' && <button className="detail-photo-delete" type="button" aria-label="删除当天照片" onClick={() => void removePhoto(photo)}>×</button>}
          </figure>)}</div> : <p className="plan-empty">还没有添加照片</p>}
        </div>
        {view === 'mine' && <button className="record-action" type="button" aria-expanded={photoEditorOpen} onClick={() => { setPhotoEditorOpen((value) => !value); setPhotoDraft([]); setPhotoFiles([]); setPhotoFeedback(''); }}><Icon name="photo" /><span>添加照片</span></button>}
        {view === 'mine' && photoEditorOpen && (
          <div className="record-editor">
            <p className="record-editor-hint">一次可以选择多张，保存后会出现在当天照片里。</p>
            <label className="photo-picker-label" htmlFor="detail-photo-input"><Icon name="photo" /><span>选择照片</span></label>
            <input id="detail-photo-input" className="photo-input" type="file" accept="image/*" multiple onChange={(event) => { const files = Array.from(event.target.files ?? []); setPhotoFiles(files); setPhotoDraft(files.map((file) => URL.createObjectURL(file))); setPhotoFeedback(''); }} />
            {photoDraft.length > 0 && <div className="photo-selection">{photoDraft.map((photo) => <img src={photo} alt="待保存照片预览" key={photo} />)}</div>}
            {photoFeedback && <p className="detail-action-feedback">{photoFeedback}</p>}
            <div className="record-editor-actions"><button type="button" onClick={() => { setPhotoEditorOpen(false); setPhotoDraft([]); setPhotoFiles([]); setPhotoFeedback(''); }}>取消</button><button type="button" onClick={() => void savePhotos()}>保存照片</button></div>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="app-shell" inert={covered} onClickCapture={(event) => acknowledgeClick(event.target)}>
      <aside className="sidebar" inert={detailState !== 'closed'}>
        <button className="brand" type="button" onClick={onReturnToLoading} aria-label="留一页给我们，返回加载页"><img className="brand-mark-image" src="/assets/brand-mark-warm-v1.png" alt="" /><img className="brand-wordmark-image" src="/assets/brand-wordmark-warm-hd.png" alt="" /></button>
        <nav className="sidebar-nav" aria-label="主要导航">
          <NavItem icon="calendar" label="日历" active={page === 'calendar'} onClick={() => goTo('calendar')} />
          <NavItem icon="invite" label="邀请" active={page === 'invite'} onClick={() => goTo('invite')} />
          <NavItem icon="plans" label="安排" active={page === 'plans'} onClick={() => goTo('plans')} />
          <NavItem icon="me" label="我的" active={page === 'me'} onClick={() => goTo('me')} />
        </nav>
        <p className="sidebar-note">把时间留给我们，也把已经发生的好事留在这里。</p>
      </aside>

      <div className="main-area" inert={detailState !== 'closed'}>
        <header className="topbar">
          <button className="mobile-brand brand" type="button" onClick={onReturnToLoading} aria-label="留一页给我们，返回加载页"><img className="mobile-brand-mark" src="/assets/mobile-brand-mark-warm-v1.png" alt="" /><img className="mobile-brand-wordmark" src="/assets/brand-wordmark-warm-hd.png" alt="" /></button>
          {cloud.isPreview && <span className="local-preview-badge" role="status">本地演示数据 · 不同步线上</span>}
          <button ref={notificationButtonRef} className="notification-button" type="button" aria-label="打开提醒" aria-expanded={noticeOpen} aria-controls="notice-panel" onClick={() => setNoticeOpen((value) => !value)}>
            <Icon name="bell" />
            {hasUnread && <i className="notification-dot" aria-hidden="true" />}
          </button>
        </header>

        {noticeOpen && notificationButtonRef.current && (
          <div className="notice-layer">
            <button className="notice-backdrop" type="button" aria-label="关闭提醒菜单" onClick={() => setNoticeOpen(false)} />
            <aside id="notice-panel" className="notice-panel" role="dialog" aria-label="提醒" style={{
              top: notificationButtonRef.current.getBoundingClientRect().bottom + window.scrollY + 8,
              right: Math.max(12, window.innerWidth - notificationButtonRef.current.getBoundingClientRect().right - window.scrollX),
            }}>
              <header><strong>提醒</strong><button type="button" aria-label="关闭提醒" onClick={() => setNoticeOpen(false)}>×</button></header>
              {cloud.status === 'ready' ? <NotificationItems
                notifications={cloud.snapshot.notifications}
                invitations={cloudInvitations}
                actorId={cloud.identity}
                onOpen={(id, date) => void openNotification(id, date)}
              /> : [
                { id: 'sample-pending', invitationId: 'sample-pending', kind: 'created', createdAt: '', readAt: null },
                { id: 'sample-confirmed', invitationId: 'sample-confirmed', kind: 'confirmed', createdAt: '', readAt: null },
              ].map((notification) => {
                const invitation = cloudInvitations.find((item) => item.id === notification.invitationId);
                const fallbackDate = notification.id === 'sample-pending' ? '2026-09-18' : '2026-09-09';
                const date = invitation?.date ?? fallbackDate;
                const title = invitation ? invitationTitle(invitation.activity) : notification.id === 'sample-pending' ? '周末计划' : '一起吃晚餐';
                const headline = notification.kind === 'confirmed' ? '你们的安排已经确定' : notification.kind === 'rejected' ? '这份邀请没有继续' : '有一项安排需要你处理';
                return <button type="button" className="notice-item" key={notification.id} onClick={() => void openNotification(notification.id, date)}>
                  <strong>{headline}</strong><span>{formatShortDate(date)} · {title}</span>
                </button>;
              })}
            </aside>
          </div>
        )}

        {page === 'calendar' && <main className="workspace" id="calendar" data-entering={monthDirection === 'enter' || undefined}>
          <header className="workspace-heading calendar-heading">
            <div className="type-lockup">
              <p className="calendar-kicker type-lockup-support">你们的共享空间</p>
              <h1 className="type-lockup-title calendar-wordmark">把时间留给我们</h1>
              <p className="workspace-copy type-lockup-copy calendar-copy">一起安排下一次见面，也记下已经发生的好事。</p>
            </div>
            <span className="connection-status"><i />共享空间已连接</span>
          </header>

          <div className="workspace-grid">
            <section className="calendar-section" aria-label="共享月历">
              <header className="calendar-toolbar">
                <div className="month-title">
                  <button className="icon-button" type="button" aria-label="上个月" onClick={() => moveMonth(-1)}>‹</button>
                  <div>
                    <strong>{year}年{month + 1}月</strong>
                    <small>选择一天查看安排与回忆</small>
                  </div>
                  <button className="icon-button" type="button" aria-label="下个月" onClick={() => moveMonth(1)}>›</button>
                </div>
                <div className="scale-buttons" role="group" aria-label="日历尺度">
                  <button className={scale === 'month' ? 'active' : ''} type="button" onClick={() => changeScale('month')}>月</button>
                  <button className={scale === 'year' ? 'active' : ''} type="button" onClick={() => changeScale('year')}>年</button>
                </div>
              </header>

              <div className={`legend ${legendOpen ? 'expanded' : ''}`} aria-label="日历图例">
                <button className="legend-toggle" type="button" aria-expanded={legendOpen} aria-controls="legend-items" onClick={() => setLegendOpen((value) => !value)}>查看状态说明</button>
                <div className="legend-items" id="legend-items">
                  <LegendMark kind="confirmed" label="已确定" />
                  <LegendMark kind="pending" label="需要处理" />
                  <LegendMark kind="him" label="他有空" />
                  <LegendMark kind="her" label="她有空" />
                  <LegendMark kind="memory-mine" label="我的回忆" />
                  <LegendMark kind="memory-partner" label="对方的回忆" />
                </div>
              </div>

              {scale === 'month' ? (
                <>
                  <div className="calendar-grid" key={`${year}-${month}`} data-direction={monthDirection}>
                    {weekdays.map((weekday) => <span className="weekday" key={weekday}>{weekday}</span>)}
                    {days.map((item, index) => {
                      const mark = viewMarks[item.date];
                      return (
                        <button
                          className={`day ${item.muted ? 'muted' : ''} ${selectedDate === item.date ? 'selected' : ''} ${todayDate === item.date ? 'today' : ''} ${mark?.primary ?? ''}`}
                          type="button"
                          key={item.date}
                          disabled={item.muted}
                          style={{ '--week': Math.floor(index / 7) } as CSSProperties}
                          onClick={(event) => openDetail(item.date, event.currentTarget)}
                        >
                          <strong>{item.day}</strong>
                          {(mark?.label || todayDate === item.date) && <small>{mark?.label || '今天'}</small>}
                          {mark && <span className="day-markers">{mark.marks.map((kind) => <i className={`marker ${kind}`} key={kind} />)}</span>}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <YearView year={year} selectedDate={selectedDate} todayDate={todayDate} marks={viewMarks} onSelect={(date) => { setSelectedDate(date); changeScale('month'); setAnchor(new Date(`${date}T00:00:00`)); }} />
              )}
            </section>

            <aside className={`upcoming-section ${upcomingOpen ? 'expanded' : ''}`}>
              <button
                className="upcoming-toggle"
                type="button"
                aria-expanded={upcomingOpen}
                aria-controls="upcoming-list"
                onClick={() => setUpcomingOpen((value) => !value)}
              >
                <span><strong>接下来</strong><small> · 最近的安排</small></span>
              </button>
              <p>你们已经确定的时间，会出现在这里。</p>
              <div className="schedule-scroll-area">
                <div className="schedule-list" id="upcoming-list" ref={upcomingListRef} tabIndex={0} role="region" aria-label="近期安排">
                  {displayedUpcoming.map((item) => (
                      <button className="schedule-item" type="button" key={item.key} onClick={(event) => { setUpcomingOpen(false); openDetail(item.dateKey, event.currentTarget); }}>
                      <strong className="schedule-date">{item.date}</strong><span className="schedule-title">{item.title}</span><small className="schedule-meta">{item.meta}</small>
                    </button>
                  ))}
                  {displayedUpcoming.length === 0 && <p className="schedule-empty">{month + 1}月还没有安排。</p>}
                </div>
                <div className="schedule-scroll-track" ref={upcomingScrollTrackRef} aria-hidden="true"><span className="schedule-scroll-thumb" ref={upcomingScrollThumbRef} /></div>
              </div>
            </aside>
          </div>
        </main>}
        {page === 'invite' && <InvitePage
          partnerName={partnerName}
          draft={inviteDraft}
          submitted={inviteSubmitted}
          feedback={inviteFeedback}
          onChange={setInviteDraft}
          onSubmit={submitInvite}
          onReset={() => { setInviteSubmitted(false); setInviteFeedback(''); setInviteDraft({ date: '', time: '', activities: [], otherActivity: '', location: '', note: '' }); }}
          onBack={() => goTo('calendar')}
        />}
        {page === 'plans' && <PlansPage onOpenDate={openDetail} items={displayedPlanItems} partnerName={partnerName} />}
        {page === 'me' && <MePage
          displayName={displayName}
          partnerName={partnerName}
          email={email}
          records={viewRecords}
          canEditAccount={!cloud.isPreview}
          canSignOut={!cloud.isPreview}
          canLeaveCouple={!cloud.isPreview && !import.meta.env.DEV}
          noticePreferences={noticePreferences}
          onToggleNotice={(key) => setNoticePreferences((value) => ({ ...value, [key]: !value[key] }))}
          onUpdateEmail={async (nextEmail) => {
            if (cloud.isPreview) throw new Error('本地演示模式不会修改线上账号。');
            const { error } = await getSupabaseBrowserRuntime().client.auth.updateUser({ email: nextEmail.trim() });
            if (error) throw error;
          }}
          onUpdatePassword={async (currentPassword, newPassword) => {
            if (cloud.isPreview) throw new Error('本地演示模式不会修改线上账号。');
            const { error } = await getSupabaseBrowserRuntime().client.auth.updateUser({
              current_password: currentPassword,
              password: newPassword,
            });
            if (error) throw error;
          }}
          onLeaveCouple={async () => {
            if (import.meta.env.DEV) {
              throw new Error('本地预览中已停用此操作，未修改线上共享空间。');
            }
            const { error } = await getSupabaseBrowserRuntime().client.rpc('leave_current_couple');
            if (error) throw error;
            await refreshCloud();
            onUnpaired();
          }}
          onSignOut={onSignOut}
          onOpenRecordEditor={(type) => { openDetail('2026-09-09', undefined, 'mine'); if (type === 'notes') setNoteEditorOpen(true); else setPhotoEditorOpen(true); }}
          onOpenRecordDate={(date, person) => openDetail(date, undefined, person)}
        />}
      </div>

      <nav inert={detailState !== 'closed'} className="mobile-bottom-nav" aria-label="移动端主导航">
        <NavItem icon="calendar" label="日历" active={page === 'calendar'} onClick={() => goTo('calendar')} />
        <NavItem icon="invite" label="邀请" active={page === 'invite'} onClick={() => goTo('invite')} />
        <NavItem icon="plans" label="安排" active={page === 'plans'} onClick={() => goTo('plans')} />
        <NavItem icon="me" label="我的" active={page === 'me'} onClick={() => goTo('me')} />
      </nav>

      {detailState !== 'closed' && (
        <>
          <aside ref={detailPanel} style={detailOrigin.current} className={`detail-panel ${detailState}`} inert={detailState === 'closing'} role="dialog" aria-modal="true" aria-label="日期详情">
            <header className="detail-header">
              <div><h2>{selectedDateLabel}</h2><p>当天安排与共同回忆</p></div>
              <button className="detail-close" type="button" aria-label="关闭日期详情" onClick={closeDetail}>×</button>
            </header>
            <div className="detail-scroll">
              <div className="status-banner"><i />{responseFeedback || (selectedInvitation ? `${invitationStatusLabel(selectedInvitation.status)} · ${invitationTitle(selectedInvitation.activity)}` : selectedLocalInvitation ? `等待确认 · ${invitationTitle(selectedLocalInvitation.activities)}` : selectedDetail.status)}</div>
              {canRespondToSelectedInvitation && !responseFeedback && (
                <section className="detail-block">
                  <h3>回应这份邀请</h3>
                  <div className="detail-response-actions">
                    <button type="button" onClick={() => void respondToSelectedInvitation({ type: selectedInvitation?.status === 'adjustment_pending' ? 'accept-adjustment' : 'confirm' })}>{selectedInvitation?.status === 'adjustment_pending' ? '接受调整' : '接受安排'}</button>
                    {selectedInvitation?.status === 'pending' && <button type="button" onClick={() => void respondToSelectedInvitation({ type: 'reject' })}>拒绝安排</button>}
                  </div>
                </section>
              )}
              <section className="detail-block">
                <h3>当天安排</h3>
                <ul className="availability-list">
                  <li><span>我的时间</span><strong>{selectedAvailability}</strong></li>
                  <li><span>对方的时间</span><strong>{selectedPartnerAvailability ? formatPeriods(selectedPartnerAvailability.periods) : selectedDetail.partnerTime}</strong></li>
                  <li><span>活动</span><strong>{selectedArrangement.activity}</strong></li>
                  <li><span>地点</span><strong>{selectedArrangement.location}</strong></li>
                </ul>
                <button className="detail-action" type="button" aria-expanded={arrangementEditorOpen} onClick={() => {
                  setArrangementEditorOpen((value) => !value);
                  setArrangementFeedback('');
                  setArrangementDraft(selectedArrangement);
                }}><Icon name="edit" /><span>编辑当天安排</span></button>
                {arrangementEditorOpen && (
                  <div className="arrangement-editor">
                    <label htmlFor="arrangement-activity">活动</label>
                    <input id="arrangement-activity" value={arrangementDraft.activity === '尚未创建安排' ? '' : arrangementDraft.activity} maxLength={40} placeholder="例如：一起吃晚饭" onChange={(event) => setArrangementDraft((value) => ({ ...value, activity: event.target.value }))} />
                    <label htmlFor="arrangement-location">地点</label>
                    <input id="arrangement-location" value={arrangementDraft.location === '未填写' ? '' : arrangementDraft.location} maxLength={80} placeholder="例如：南山书店附近" onChange={(event) => setArrangementDraft((value) => ({ ...value, location: event.target.value }))} />
                    <button className="detail-action" type="button" onClick={() => {
                      setArrangements((value) => ({ ...value, [selectedDate]: {
                        activity: arrangementDraft.activity.trim() || '尚未创建安排',
                        location: arrangementDraft.location.trim() || '未填写',
                      } }));
                      setArrangementFeedback('当天安排已保存');
                      setArrangementEditorOpen(false);
                    }}><Icon name="check" /><span>保存安排</span></button>
                  </div>
                )}
                {arrangementFeedback && <p className="detail-action-feedback">{arrangementFeedback}</p>}
              </section>
              <section className="detail-block availability-block">
                <h3>我的可用时间</h3>
                <button
                  className="detail-action"
                  type="button"
                  aria-expanded={availabilityEditorOpen}
                  aria-controls="availability-editor"
                  onClick={() => {
                    setAvailabilityEditorOpen((value) => !value);
                    setAvailabilityFeedback('');
                    setAvailability(availabilityByDate[selectedDate]?.split('、') ?? []);
                  }}
                >
                  <Icon name="clock" />
                  <span>编辑我的可用时间</span>
                </button>
                {availabilityEditorOpen && (
                  <div className="availability-editor" id="availability-editor">
                    <div className="availability-options" role="group" aria-label="选择多个可用时间">
                      {['上午', '下午', '晚上'].map((time) => (
                        <button className={`availability-option ${availability.includes(time) ? 'active' : ''}`} type="button" aria-pressed={availability.includes(time)} key={time} onClick={() => setAvailability((items) => items.includes(time) ? items.filter((item) => item !== time) : [...items, time])}>{time}</button>
                      ))}
                    </div>
                    <button className="detail-action detail-save-action" type="button" onClick={async () => {
                      const value = availability.join('、');
                      setAvailabilityByDate((items) => {
                        const next = { ...items };
                        if (value) next[selectedDate] = value;
                        else delete next[selectedDate];
                        return next;
                      });
                      setAvailabilityEditorOpen(false);
                      setAvailabilityFeedback(value ? `已保存这一天的可用时间：${value}` : '已清除这一天的可用时间');
                      if (cloudRepository) {
                        const periods = availability
                          .map(periodFromLabel)
                          .filter((period): period is 'morning' | 'afternoon' | 'evening' => Boolean(period));
                        try {
                          await cloudRepository.saveAvailability({ date: selectedDate, periods, note: '' });
                          await refreshCloud();
                        } catch {
                          setAvailabilityFeedback('本地已保存，但云端同步失败，请稍后重试');
                        }
                      }
                    }}><Icon name="check" /><span>保存时间</span></button>
                  </div>
                )}
                {availabilityFeedback && <p className="detail-action-feedback">{availabilityFeedback}</p>}
              </section>
              <section className="detail-block">
                <div className="record-toolbar"><h3>文字记录</h3>
                  <RecordSwitcher view={recordView} partnerName={partnerName} direction={recordViewDirection} disabled={Boolean(recordTransition)} onChange={changeRecordView} />
                </div>
                {renderRecordLayers(renderNoteLayer)}
              </section>
              <section className="detail-block">
                <h3>当天的照片</h3>
                {renderRecordLayers(renderPhotoLayer)}
              </section>
            </div>
          </aside>
          <button className="detail-backdrop" type="button" aria-label="关闭日期详情" onClick={closeDetail} />
          {detailPhotoPreview && <PhotoViewer key={detailPhotoPreview} src={detailPhotoPreview} alt="当天照片大图" onClose={() => setDetailPhotoPreview(null)} />}
        </>
      )}
    </div>
  );
}

export function App() {
  const [authView, setAuthView] = useState<AuthView>('login');
  const previewMode = new URLSearchParams(window.location.search).get('preview');
  const [startupState, setStartupState] = useState<AuthStartupState>(() => {
    if (previewMode === 'notifications' || previewMode === 'calendar' || previewMode === 'isolated') return 'workspace';
    try {
      window.localStorage.removeItem('quietly-kept-remembered-email');
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
    if (hasAuthCallbackInUrl()) return 'auth';
    try {
      return window.localStorage.getItem('quietly-kept-remember-login') === 'true' ? 'workspace' : 'auth';
    } catch {
      return 'auth';
    }
  });

  const enterWorkspace = () => {
    window.scrollTo(0, 0);
    setStartupState('workspace');
  };
  const returnToLogin = () => {
    clearRememberedLogin();
    setStartupState('auth');
  };
  const signOut = async () => {
    if (previewMode === 'notifications' || previewMode === 'calendar' || previewMode === 'isolated') {
      throw new Error('本地演示模式未连接线上账号。');
    }
    const { error } = await getSupabaseBrowserRuntime().client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    clearRememberedLogin();
    setStartupState('auth');
  };
  if (startupState === 'workspace') return <WorkspaceApp onSignOut={signOut} onSessionMissing={returnToLogin} />;
  return <AuthScreen view={authView} onViewChange={setAuthView} onLoginSuccess={enterWorkspace} />;
}

function NavItem({ icon, label, active = false, onClick }: { icon: 'calendar' | 'invite' | 'plans' | 'me'; label: string; active?: boolean; onClick?: () => void }) {
  return <button data-nav={icon} className={`nav-item ${active ? 'active' : ''}`} type="button" onClick={onClick}><Icon name={icon} /><span>{label}</span></button>;
}

type InviteDraft = { date: string; time: string; activities: string[]; otherActivity: string; location: string; note: string };

function InviteTime({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState('');
  const open = () => {
    const panel = dialog.current!;
    setPending(value || '18:00');
    panel.showModal();
    requestAnimationFrame(() => {
      if (!panel.open) return;
      const selected = panel.querySelectorAll<HTMLButtonElement>('[aria-pressed=true]');
      selected.forEach(item => item.scrollIntoView({ block: 'center' }));
      selected[0]?.focus({ preventScroll: true });
    });
  };
  const choose = (time: string) => {
    onChange(time);
    dialog.current?.close();
  };
  const column = (hour: boolean) => {
    const label = hour ? '小时' : '分钟';
    const count = hour ? 24 : 60;
    const current = hour ? pending.slice(0, 2) : pending.slice(3);
    const select = (digits: string) => {
      setPending(hour ? digits + pending.slice(2) : pending.slice(0, 3) + digits);
    };
    return <div className="time-column" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="time-options">
        {Array.from({ length: count }, (_, index) => {
          const digits = String(index).padStart(2, '0');
          return <button type="button" key={digits} aria-pressed={digits === current}
            tabIndex={digits === current ? 0 : -1}
            onClick={() => select(digits)}
            onKeyDown={event => {
              const next = event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1
                : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null;
              if (next === null) return;
              event.preventDefault();
              const option = event.currentTarget.parentElement?.children[(next + count) % count] as HTMLButtonElement;
              option.focus();
              option.click();
            }}>{digits}</button>;
        })}
      </div>
    </div>;
  };
  return <div className="field">
    <span>时间</span>
    <button type="button" className="time-trigger" aria-haspopup="dialog" aria-label={`时间，${value || '选择时间'}`} onClick={open}>
      <span key={value}>{value || '--:--'}</span><Icon name="clock" />
    </button>
    <dialog ref={dialog} className="date-picker time-picker" aria-label="选择邀请时间"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="date-paper">
        <header><strong>选择时间</strong><output key={pending}>{pending}</output></header>
        <div className="time-columns">{column(true)}{column(false)}</div>
        <footer>
          <button type="button" disabled={!value} onClick={() => choose('')}>清除</button>
          <button type="button" onClick={() => dialog.current?.close()}>取消</button>
          <button type="button" className="time-confirm" onClick={() => choose(pending)}>确定</button>
        </footer>
      </div>
    </dialog>
  </div>;
}

function InviteDate({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cursor, setCursor] = useState(() => new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const now = new Date();
  const today = formatDate(now.getFullYear(), now.getMonth(), now.getDate());
  const choose = (date: string) => {
    onChange(date);
    dialog.current?.close();
  };
  return (
    <div className="field invite-date">
      <span>日期</span>
      <button type="button" className="date-trigger" aria-haspopup="dialog" aria-label={`日期，${value || '选择日期'}`} onClick={() => {
        setCursor(value ? new Date(`${value}T00:00:00`) : new Date());
        dialog.current?.showModal();
      }}>
        <span key={value}>{value ? formatInviteDateTime(value, '') : '选择日期'}</span><Icon name="calendar" />
      </button>
      <dialog ref={dialog} className="date-picker" aria-label="选择邀请日期" onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}>
        <div className="date-paper">
          <header>
            <button type="button" aria-label="上个月" onClick={() => setCursor(new Date(year, month - 1, 1))}><Icon name="arrow-left" /></button>
            <strong aria-live="polite">{year}年{month + 1}月</strong>
            <button type="button" aria-label="下个月" onClick={() => setCursor(new Date(year, month + 1, 1))}><Icon name="arrow-right" /></button>
          </header>
          <div className="date-days" key={`${year}-${month}`}>
            {weekdays.map((day) => <span key={day}>{day}</span>)}
            {getMonthDays(year, month).map((item, index) => item.muted ? <span key={index} /> : (
              <button type="button" key={item.date} aria-label={item.date} aria-pressed={item.date === value}
                aria-current={item.date === today ? 'date' : undefined} style={{ '--week': Math.floor(index / 7) } as CSSProperties}
                onClick={() => choose(item.date)}>{item.day}</button>
            ))}
          </div>
          <footer>
            <button type="button" onClick={() => choose(today)}>今天</button>
            <button type="button" disabled={!value} onClick={() => choose('')}>清除</button>
            <button type="button" onClick={() => dialog.current?.close()}>取消</button>
          </footer>
        </div>
      </dialog>
    </div>
  );
}

function InvitePage({ partnerName, draft, submitted, feedback, onChange, onSubmit, onReset, onBack }: {
  partnerName: string;
  draft: InviteDraft;
  submitted: boolean;
  feedback: string;
  onChange: (draft: InviteDraft) => void;
  onSubmit: () => void;
  onReset: () => void;
  onBack: () => void;
}) {
  const activities = ['一起吃饭', '散步聊天', '看电影', '看展览', '喝咖啡', '其他'];
  const toggleActivity = (activity: string) => onChange({ ...draft, activities: draft.activities.includes(activity) ? draft.activities.filter((item) => item !== activity) : [...draft.activities, activity] });
  const activityText = draft.activities.map((activity) => activity === '其他' ? draft.otherActivity || '其他' : activity).join('、') || '暂时不确定';
  const dateText = draft.date ? formatInviteDateTime(draft.date, draft.time) : '还没有填写';
  return (
    <main className="workspace">
      <header className="workspace-heading">
        <div className="type-lockup"><p className="eyebrow type-lockup-eyebrow type-lockup-support">把下一次见面写下来</p><h1 className="type-lockup-title">发起邀请</h1><p className="workspace-copy type-lockup-copy type-lockup-support">留下一段具体的时间，也给这次见面留一点期待。</p></div>
        <span className="connection-status"><i />共享空间已连接</span>
      </header>
      <div className={`invite-layout ${submitted ? 'submitted' : ''}`}>
        <section className="invite-card" aria-label="发起邀请表单">
          {!submitted ? <form className="invite-form" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
            {feedback && <p className="invite-feedback" role="status">{feedback}</p>}
            <div className="invite-recipient-summary"><span className="contact-avatar">{partnerName.slice(0, 1)}</span><p><span>这份邀请会发给</span><strong>{partnerName}</strong></p></div>
            <InviteSection title="什么时候见面" copy="先约下一个舒服的时间，之后还可以再调整。">
              <div className="field-grid">
                <InviteDate value={draft.date} onChange={(date) => onChange({ ...draft, date })} />
                <InviteTime value={draft.time} onChange={(time) => onChange({ ...draft, time })} />
              </div>
            </InviteSection>
            <InviteSection title="去做什么" copy="可以多选、单选，也可以先不选。">
              <div className="activity-grid">{activities.map((activity) => <label className={`activity-option ${draft.activities.includes(activity) ? 'active' : ''}`} key={activity}><input type="checkbox" checked={draft.activities.includes(activity)} onChange={() => toggleActivity(activity)} /><span>{activity}</span></label>)}</div>
              {draft.activities.includes('其他') && <label className="field activity-other open">其他活动<input value={draft.otherActivity} maxLength={40} placeholder="例如：去逛花市" onChange={(event) => onChange({ ...draft, otherActivity: event.target.value })} /></label>}
            </InviteSection>
            <InviteSection title="在哪里见面" copy="写下一个你们都容易找到的地方。"><label className="field">地点<input value={draft.location} placeholder="例如：南山书店附近的咖啡店" onChange={(event) => onChange({ ...draft, location: event.target.value })} /></label></InviteSection>
            <InviteSection title="留言" copy="一句轻松的话就好，不填写也可以。"><label className="field">留言<textarea value={draft.note} maxLength={120} placeholder="例如：最近天气很好，想和你一起走走。" onChange={(event) => onChange({ ...draft, note: event.target.value })} /></label></InviteSection>
            <div className="invite-actions"><button className="secondary-button" type="button" onClick={onBack}>回到日历</button><button className="primary-button" type="submit"><span>生成邀请</span><Icon name="invite" /></button></div>
          </form> : <div className="invite-result">{feedback && <p className="invite-feedback" role="status">{feedback}</p>}<div className="success-banner"><i aria-hidden="true">✓</i><div><strong>邀请已经写好了</strong><span>把这张卡片交给对方，等一个回复。</span></div></div><article className="result-card" aria-label="已生成的邀请卡片"><div className="result-card-header"><div><h2>一起见面吧</h2><p>写给{partnerName}的邀请</p></div><span className="result-status"><i />等待回应</span></div><dl className="preview-list"><PreviewRow label="时间" value={dateText} /><PreviewRow label="去做什么" value={activityText} /><PreviewRow label="地点" value={draft.location || '未填写'} /><PreviewRow label="留言" value={draft.note || '没有留言'} /></dl><div className="result-actions"><button className="secondary-button" type="button" onClick={onBack}>回到日历</button><button className="primary-button" type="button" onClick={onReset}>再发起一份</button></div></article></div>}
        </section>
        <aside className="invite-preview"><h2>邀请预览</h2><p>填写时，这里会帮你记住这份邀请的样子。</p><div className="preview-note">一份好的邀请，不需要太多话。把时间和心意说清楚，就已经足够。</div><dl className="preview-list"><PreviewRow label="对象" value={partnerName} /><PreviewRow label="时间" value={dateText} /><PreviewRow label="去做什么" value={activityText} /><PreviewRow label="地点" value={draft.location || '还没有填写'} /><PreviewRow label="留言" value={draft.note || '还没有填写'} /></dl></aside>
      </div>
    </main>
  );
}

function InviteSection({ title, copy, children }: { title: string; copy: string; children: ReactNode }) {
  return <section className="invite-form-section"><h2>{title}</h2><p>{copy}</p>{children}</section>;
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return <div className="preview-row"><dt>{label}</dt><dd>{value}</dd></div>;
}

type PlanViewItem = {
  date: string;
  title: string;
  meta: string;
  status: string;
  tone: 'pending' | 'confirmed';
  group: PlanBucket;
  key: string;
  dateKey: string;
};

type PlanGroupKey = PlanBucket;

const planGroupCopy: Record<PlanGroupKey, { title: string; copy: string }> = {
  mine: { title: '待我处理', copy: '回应之后，这份安排才会真正确定下来。' },
  partner: { title: '待对方处理', copy: '等对方回应后，这份安排才会真正确定下来。' },
  confirmed: { title: '已确认', copy: '你们已经约好的下一次见面。' },
  ended: { title: '已结束', copy: '已经发生过的安排会留在这里。' },
};

export function PlansPage({ onOpenDate, items, partnerName }: { onOpenDate: (date: string) => void; items: PlanViewItem[]; partnerName: string }) {
  const [selectedGroup, setSelectedGroup] = useState<PlanGroupKey | null>(null);
  const grouped = useMemo(() => ({
    mine: items.filter((item) => item.group === 'mine'),
    partner: items.filter((item) => item.group === 'partner'),
    confirmed: items.filter((item) => item.group === 'confirmed'),
    ended: items.filter((item) => item.group === 'ended'),
  }), [items]);
  useEffect(() => {
    document.body.style.overflow = selectedGroup ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [selectedGroup]);

  const renderPlanItem = (item: PlanViewItem) => (
    <article className="plan-item" key={item.key}>
      <div className="plan-main">
        <span className="plan-date">{item.date}</span>
        <strong className="plan-title">{item.title}</strong>
        <span className="plan-meta">{item.meta}</span>
        <span className={`plan-status ${item.tone}`}><i />{item.status}</span>
      </div>
      <button className={`plan-action ${item.tone === 'pending' ? 'pending' : ''}`} type="button" aria-label={`查看${item.title}`} onClick={() => onOpenDate(item.dateKey)} />
    </article>
  );

  const renderPlanGroup = (group: PlanGroupKey, modal = false) => {
    const list = grouped[group];
    const visible = modal ? list : list.slice(0, 3);
    return (
      <section className={`plans-section plans-section-${group}${modal ? ' plans-section-modal' : ''}`} aria-label={planGroupCopy[group].title}>
        {!modal && (
          <div className="plans-section-header">
            <div><h2>{planGroupCopy[group].title}</h2><p>{group === 'partner' ? `等待${partnerName}回应后，这份安排才会真正确定下来。` : planGroupCopy[group].copy}</p></div>
            <span className="plans-count" aria-label={`${list.length} 项`}>{list.length}</span>
          </div>
        )}
        {visible.length > 0 ? visible.map(renderPlanItem) : <p className="plan-empty">{group === 'mine' ? '暂时没有需要回应的邀请。' : group === 'partner' ? '暂时没有等待对方回应的安排。' : group === 'confirmed' ? '还没有已经确定的安排。' : '还没有结束的安排。'}</p>}
        {!modal && list.length > 3 && <button className="plans-view-all" type="button" onClick={() => setSelectedGroup(group)}>查看全部 <span>({list.length})</span></button>}
      </section>
    );
  };

  return (
    <>
      <main className="workspace">
        <header className="workspace-heading"><div className="type-lockup"><p className="eyebrow type-lockup-eyebrow type-lockup-support">把已经约好的时间收在这里</p><h1 className="type-lockup-title">我的安排</h1><p className="workspace-copy type-lockup-copy type-lockup-support">先处理需要回应的邀请，再看看接下来已经确定的见面。</p></div><span className="connection-status"><i />共享空间已连接</span></header>
        <div className="plans-layout">
          {renderPlanGroup('mine')}
          {renderPlanGroup('partner')}
          {renderPlanGroup('confirmed')}
          {renderPlanGroup('ended')}
        </div>
      </main>
      {selectedGroup && (
        <div className="plans-browser open" role="presentation" onClick={() => setSelectedGroup(null)}>
          <section className="plans-browser-inner" role="dialog" aria-modal="true" aria-labelledby="plans-browser-title" onClick={(event) => event.stopPropagation()}>
            <header className="plans-browser-header">
              <div>
                <h2 id="plans-browser-title">{planGroupCopy[selectedGroup].title}</h2>
                <p>{selectedGroup === 'partner' ? `等待${partnerName}回应后，这份安排才会真正确定下来。` : planGroupCopy[selectedGroup].copy}</p>
              </div>
              <div className="plans-browser-actions">
                <span className="plans-count" aria-label={`${grouped[selectedGroup].length} 项`}>{grouped[selectedGroup].length}</span>
                <button type="button" aria-label={`关闭${planGroupCopy[selectedGroup].title}`} onClick={() => setSelectedGroup(null)}>×</button>
              </div>
            </header>
            <div className="plans-browser-list">
              {renderPlanGroup(selectedGroup, true)}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function MePage({ displayName, partnerName, email, records, canLeaveCouple = true, canEditAccount = true, canSignOut = true, noticePreferences, onToggleNotice, onUpdateEmail, onUpdatePassword, onLeaveCouple, onSignOut, onOpenRecordEditor, onOpenRecordDate }: {
  displayName: string;
  partnerName: string;
  email: string;
  records: RecordsViewModel;
  canLeaveCouple?: boolean;
  canEditAccount?: boolean;
  canSignOut?: boolean;
  noticePreferences: { invite: boolean; changes: boolean };
  onToggleNotice: (key: 'invite' | 'changes') => void;
  onUpdateEmail: (email: string) => Promise<void>;
  onUpdatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onLeaveCouple: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenRecordEditor: (type: 'notes' | 'photos') => void;
  onOpenRecordDate: (date: string, person: RecordPerson) => void;
}) {
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [recordsType, setRecordsType] = useState<RecordType>('notes');
  const [recordsPerson, setRecordsPerson] = useState<RecordPerson>('mine');
  const [recordsPersonDirection, setRecordsPersonDirection] = useState<'next' | 'previous' | null>(null);
  const [recordsSearch, setRecordsSearch] = useState('');
  const [recordsVisibleLimit, setRecordsVisibleLimit] = useState(6);
  const [photoPreview, setPhotoPreview] = useState<RecordItem | null>(null);
  const [panel, setPanel] = useState<'profile' | 'space' | null>(null);
  const [editor, setEditor] = useState<'email' | 'password' | null>(null);
  const [emailDraft, setEmailDraft] = useState(email);
  const [passwordDraft, setPasswordDraft] = useState({ current: '', next: '' });
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountFeedback, setAccountFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const leaveCouple = async () => {
    if (!window.confirm('确定取消配对吗？历史内容会保留，之后你们重新配对时可以恢复。')) return;
    setAccountBusy(true);
    setAccountFeedback(null);
    try {
      await onLeaveCouple();
      setPanel(null);
      setAccountFeedback({ type: 'success', text: '已取消配对，共享内容已保留。' });
    } catch (error) {
      setAccountFeedback({ type: 'error', text: error instanceof Error ? error.message : '取消配对失败，请稍后重试。' });
    } finally {
      setAccountBusy(false);
    }
  };
  useEffect(() => {
    document.body.style.overflow = recordsOpen ? 'hidden' : '';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (photoPreview) setPhotoPreview(null);
      else if (recordsOpen) setRecordsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [photoPreview, recordsOpen]);

  const [entryType, setEntryType] = useState<RecordType>('plans');
  const openRecords = (type: RecordType) => {
    setEntryType(type);
    setRecordsType(type);
    setRecordsPerson('mine');
    setRecordsPersonDirection(null);
    setRecordsSearch('');
    setRecordsVisibleLimit(6);
    setPhotoPreview(null);
    setRecordsOpen(true);
  };

  const saveEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextEmail = emailDraft.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      setAccountFeedback({ type: 'error', text: '请输入有效的邮箱地址。' });
      return;
    }
    setAccountBusy(true);
    setAccountFeedback(null);
    try {
      await onUpdateEmail(nextEmail);
      setEditor(null);
      setAccountFeedback({ type: 'success', text: '验证邮件已发送，请完成验证后生效。' });
    } catch (error) {
      setAccountFeedback({ type: 'error', text: error instanceof Error ? error.message : '邮箱修改失败，请稍后重试。' });
    } finally {
      setAccountBusy(false);
    }
  };

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passwordDraft.current || passwordDraft.next.length < 6) {
      setAccountFeedback({ type: 'error', text: '请输入当前密码，并设置至少 6 位的新密码。' });
      return;
    }
    setAccountBusy(true);
    setAccountFeedback(null);
    try {
      await onUpdatePassword(passwordDraft.current, passwordDraft.next);
      setEditor(null);
      setPasswordDraft({ current: '', next: '' });
      setAccountFeedback({ type: 'success', text: '密码已更新。' });
    } catch (error) {
      setAccountFeedback({ type: 'error', text: error instanceof Error ? error.message : '密码修改失败，请稍后重试。' });
    } finally {
      setAccountBusy(false);
    }
  };

  const signOut = async () => {
    setAccountBusy(true);
    setAccountFeedback(null);
    try {
      await onSignOut();
    } catch (error) {
      setAccountFeedback({ type: 'error', text: error instanceof Error ? error.message : '退出登录失败，请稍后重试。' });
      setAccountBusy(false);
    }
  };

  return (
    <>
      <main className="workspace">
      <header className="workspace-heading">
        <div className="type-lockup"><p className="eyebrow type-lockup-eyebrow type-lockup-support">只属于你们的这一页</p><h1 className="type-lockup-title">我的</h1><p className="workspace-copy type-lockup-copy type-lockup-support">看看你们一起留下了什么，也调整这里的提醒方式。</p></div>
        <span className="connection-status"><i />共享空间已连接</span>
      </header>
      <div className="me-layout">
        <section className="me-card" aria-labelledby="me-profile-title">
          <div className="me-profile"><span className="me-avatar" aria-hidden="true">{displayName.slice(0, 1)}</span><div><h2 id="me-profile-title">{displayName}</h2><p>和{partnerName}一起使用这个共享空间</p></div></div>
          <div className="me-stats" aria-label="共同记录统计">
            <button className="me-stat" type="button" data-record="plans" onClick={() => openRecords('plans')}><Icon name="calendar" /><strong>{records.plans.length}</strong><span>共同安排</span></button>
            <button className="me-stat" type="button" data-record="notes" onClick={() => openRecords('notes')}><Icon name="edit" /><strong>{records.notes.mine.length}</strong><span>文字记录</span></button>
            <button className="me-stat" type="button" data-record="photos" onClick={() => openRecords('photos')}><Icon name="photo" /><strong>{records.photos.mine.length}</strong><span>照片回忆</span></button>
          </div>
        </section>

        <section className="me-card" aria-labelledby="me-space-title">
          <h2 id="me-space-title">共享空间</h2>
          <p className="me-card-copy">你们的连接保持正常，新的安排会同步出现在日历里。</p>
          <div className="me-list">
            <div className="me-row"><div><strong>共享对象</strong><span>{partnerName}</span></div><span className="plan-status confirmed"><i />已连接</span></div>
            <div className="me-row"><div><strong>最近一次同步</strong><span>刚刚</span></div><span className="plan-status confirmed"><i />正常</span></div>
          </div>
        </section>

        <section className="me-card" aria-labelledby="me-preference-title">
          <h2 id="me-preference-title">提醒偏好</h2>
          <p className="me-card-copy">只在有新的安排或需要你回应时提醒。</p>
          <div className="me-list">
            <div className="me-row"><div><strong>新邀请提醒</strong><span>有人发来新的见面邀请时</span></div><button className={`me-switch ${noticePreferences.invite ? 'active' : ''}`} type="button" aria-label={`新邀请提醒 ${noticePreferences.invite ? '已开启' : '已关闭'}`} aria-pressed={noticePreferences.invite} onClick={() => onToggleNotice('invite')} /></div>
            <div className="me-row"><div><strong>安排变更提醒</strong><span>时间、地点或状态发生变化时</span></div><button className={`me-switch ${noticePreferences.changes ? 'active' : ''}`} type="button" aria-label={`安排变更提醒 ${noticePreferences.changes ? '已开启' : '已关闭'}`} aria-pressed={noticePreferences.changes} onClick={() => onToggleNotice('changes')} /></div>
          </div>
        </section>

        <aside className="me-card" aria-labelledby="me-actions-title">
          <h2 id="me-actions-title">账号与空间</h2>
          <button className="me-action" type="button" aria-expanded={panel === 'profile'} onClick={() => { setPanel(panel === 'profile' ? null : 'profile'); setEditor(null); setAccountFeedback(null); }}>个人资料</button>
          {panel === 'profile' && <div className="me-detail-panel me-profile-detail">
            <div className="me-profile-info">
              <div className="me-detail-line"><span>昵称</span><strong>{displayName}</strong></div>
              <div className="me-detail-line"><span>登录邮箱</span><strong>{email || '暂不可用'}</strong></div>
              <div className="me-detail-line"><span>共享对象</span><strong>{partnerName}</strong></div>
            </div>
            <div className="me-subactions" aria-label="账号修改">
              <button className="me-subaction" type="button" disabled={!canEditAccount} aria-expanded={editor === 'email'} onClick={() => { setEmailDraft(email); setAccountFeedback(null); setEditor(editor === 'email' ? null : 'email'); }}>修改邮箱</button>
              {editor === 'email' && <form className="me-password-form" onSubmit={(event) => void saveEmail(event)}>
                <label htmlFor="me-email-draft">新邮箱</label>
                <input id="me-email-draft" type="email" value={emailDraft} placeholder="输入新的登录邮箱" onChange={(event) => setEmailDraft(event.target.value)} required />
                <button className="me-password-submit" type="submit" disabled={accountBusy}>{accountBusy ? '正在提交…' : '发送验证邮件'}</button>
              </form>}
              <button className="me-subaction" type="button" disabled={!canEditAccount} aria-expanded={editor === 'password'} onClick={() => { setAccountFeedback(null); setEditor(editor === 'password' ? null : 'password'); }}>修改密码</button>
              {editor === 'password' && <form className="me-password-form" onSubmit={(event) => void savePassword(event)}>
                <label htmlFor="me-current-password">当前密码</label>
                <input id="me-current-password" type="password" autoComplete="current-password" value={passwordDraft.current} onChange={(event) => setPasswordDraft((value) => ({ ...value, current: event.target.value }))} required />
                <label htmlFor="me-new-password">新密码</label>
                <input id="me-new-password" type="password" autoComplete="new-password" value={passwordDraft.next} placeholder="至少 6 位字符" onChange={(event) => setPasswordDraft((value) => ({ ...value, next: event.target.value }))} minLength={6} required />
                <button className="me-password-submit" type="submit" disabled={accountBusy}>{accountBusy ? '正在保存…' : '保存新密码'}</button>
              </form>}
            </div>
          </div>}
          <button className="me-action" type="button" aria-expanded={panel === 'space'} onClick={() => { setPanel(panel === 'space' ? null : 'space'); setEditor(null); setAccountFeedback(null); }}>共享空间设置</button>
          {panel === 'space' && <div className="me-detail-panel me-space-detail">
            <div className="me-detail-line"><span>空间名称</span><strong>留一页给我们</strong></div>
            <div className="me-detail-line"><span>同步状态</span><strong>正常</strong></div>
            <div className="me-detail-line"><span>共享对象</span><strong>{partnerName}</strong></div>
            <div className="me-space-danger">
              <div><span>{canLeaveCouple ? '保留历史内容，停止你们之间的共享。' : '本地预览中已停用此操作。'}</span></div>
              <button className="me-action me-action-danger" type="button" disabled={accountBusy || !canLeaveCouple} onClick={() => void leaveCouple()}>{accountBusy ? '正在取消…' : '取消配对'}</button>
            </div>
          </div>}
          <button className="me-action" type="button" disabled={accountBusy || !canSignOut} onClick={() => void signOut()}>{accountBusy ? '正在退出…' : '退出登录'}</button>
          {accountFeedback && <p className={`me-feedback ${accountFeedback.type}`} role={accountFeedback.type === 'error' ? 'alert' : 'status'}>{accountFeedback.text}</p>}
        </aside>
      </div>
      </main>
      <RecordsBrowser
        records={records}
        partnerName={partnerName}
        open={recordsOpen}
        entryType={entryType}
        type={recordsType}
        person={recordsPerson}
        personDirection={recordsPersonDirection}
        search={recordsSearch}
        visibleLimit={recordsVisibleLimit}
        photoPreview={photoPreview}
        onClose={() => setRecordsOpen(false)}
        onTypeChange={(value) => { setRecordsType(value); setRecordsPerson('mine'); setRecordsPersonDirection(null); setRecordsVisibleLimit(6); setRecordsSearch(''); setPhotoPreview(null); }}
        onPersonChange={(value) => {
          if (value === recordsPerson) return;
          setRecordsPersonDirection(value === 'partner' ? 'next' : 'previous');
          setRecordsPerson(value);
          setRecordsVisibleLimit(6);
          setPhotoPreview(null);
        }}
        onSearchChange={(value) => { setRecordsSearch(value); setRecordsVisibleLimit(6); }}
        onLoadMore={() => setRecordsVisibleLimit((value) => value + 6)}
        onPhotoOpen={setPhotoPreview}
        onPhotoClose={() => setPhotoPreview(null)}
        onAdd={(value) => { if (recordsPerson !== 'mine') return; setRecordsOpen(false); onOpenRecordEditor(value); }}
        onOpenDate={(date) => { setPhotoPreview(null); onOpenRecordDate(date, recordsPerson); }}
      />
    </>
  );
}

function RecordSwitcher({
  view,
  partnerName,
  direction,
  disabled = false,
  onChange,
}: {
  view: 'mine' | 'partner';
  partnerName: string;
  direction: 'next' | 'previous';
  disabled?: boolean;
  onChange: (value: 'mine' | 'partner') => void;
}) {
  const switcherRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ left: 7, width: 16 });
  useLayoutEffect(() => {
    const switcher = switcherRef.current;
    if (!switcher) return;
    const updateIndicator = () => {
      const activeButton = switcher.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (!activeButton) return;
      const switcherBounds = switcher.getBoundingClientRect();
      const buttonBounds = activeButton.getBoundingClientRect();
      setIndicator({
        left: buttonBounds.left - switcherBounds.left + 7,
        width: Math.max(14, buttonBounds.width - 14),
      });
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [view, partnerName]);

  return (
    <div
      ref={switcherRef}
      className="record-switcher"
      data-direction={direction}
      role="tablist"
      aria-label="切换记录查看对象"
      style={{ '--indicator-left': `${indicator.left}px`, '--indicator-width': `${indicator.width}px` } as CSSProperties}
    >
      <span className="record-switch-indicator" aria-hidden="true" />
      <button className={`record-switch ${view === 'mine' ? 'active' : ''}`} type="button" disabled={disabled} aria-pressed={view === 'mine'} onClick={() => onChange('mine')}>我</button>
      <button className={`record-switch ${view === 'partner' ? 'active' : ''}`} type="button" disabled={disabled} aria-pressed={view === 'partner'} onClick={() => onChange('partner')}>{partnerName}</button>
    </div>
  );
}

function RecordMonth({ month, count, initiallyOpen, children }: {
  month: string;
  count: number;
  initiallyOpen: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const foldRef = useRef<HTMLDivElement>(null);
  const lastOpen = useRef<boolean | null>(null);
  const open = expanded ?? initiallyOpen;
  useLayoutEffect(() => {
    const fold = foldRef.current;
    if (!fold) return;
    if (lastOpen.current === null) {
      lastOpen.current = open;
      fold.style.height = open ? 'auto' : '0px';
      return;
    }
    if (lastOpen.current === open) return;
    lastOpen.current = open;

    const content = fold.querySelector<HTMLElement>('.records-month-content');
    if (!content) return;
    const items = fold.querySelectorAll<HTMLElement>('.records-note, .records-plan, .records-photo-item');
    if (typeof fold.animate !== 'function' || typeof Element.prototype.animate !== 'function') {
      fold.style.height = open ? 'auto' : '0px';
      items.forEach((item) => {
        item.style.opacity = open ? '1' : '0';
        item.style.transform = open ? 'none' : 'translateY(-12px) scale(.985)';
      });
      return;
    }
    const fromHeight = fold.getBoundingClientRect().height;
    const oldHeight = fold.getAnimations().filter((animation) => animation.id === 'record-month-height');
    oldHeight.forEach((animation) => animation.cancel());
    fold.style.height = `${fromHeight}px`;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targetHeight = open ? content.scrollHeight : 0;
    const heightAnimation = fold.animate(
      [{ height: `${fromHeight}px` }, { height: `${targetHeight}px` }],
      {
        id: 'record-month-height',
        duration: reduceMotion ? 180 : open ? 720 : 530,
        easing: reduceMotion ? 'ease-out' : 'cubic-bezier(.4, 0, .2, 1)',
        fill: 'both',
      },
    );
    heightAnimation.onfinish = () => {
      if (lastOpen.current !== open) return;
      fold.style.height = open ? 'auto' : '0px';
      heightAnimation.cancel();
    };

    items.forEach((item, index) => {
      const current = getComputedStyle(item);
      const fromOpacity = Number(current.opacity);
      const fromTransform = current.transform === 'none' ? 'translateY(0) scale(1)' : current.transform;
      const itemAnimations = item.getAnimations().filter((animation) => animation.id === 'record-month-item');
      const isReversing = itemAnimations.length > 0;
      itemAnimations.forEach((animation) => animation.cancel());
      const frames = open ? [
        {
          opacity: isReversing ? fromOpacity : fromHeight === 0 ? 0 : fromOpacity,
          transform: isReversing ? fromTransform : fromHeight === 0 ? 'translateY(16px) scale(.975)' : fromTransform,
        },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ] : [
        { opacity: fromOpacity, transform: fromTransform },
        { opacity: 0, transform: 'translateY(-12px) scale(.985)' },
      ];
      const itemAnimation = item.animate(frames, {
        id: 'record-month-item',
        duration: reduceMotion ? 150 : open ? 480 : 300,
        delay: reduceMotion ? 0 : Math.min(index, 4) * (open ? 60 : 28),
        easing: reduceMotion ? 'ease-out' : 'cubic-bezier(.4, 0, .2, 1)',
        fill: 'both',
      });
      itemAnimation.onfinish = () => {
        if (lastOpen.current !== open) return;
        item.style.opacity = open ? '1' : '0';
        item.style.transform = open ? 'none' : 'translateY(-12px) scale(.985)';
        itemAnimation.cancel();
      };
    });
  }, [open]);
  return (
    <div className="records-month" data-toggled={expanded !== null || undefined}>
      <button type="button" className="records-month-toggle" aria-expanded={open} onClick={() => setExpanded(!open)}>
        <span>{month.slice(0, 4)}年{Number(month.slice(5))}月</span>
        <span className="records-month-count">{count} 条</span>
      </button>
      <div ref={foldRef} className="records-month-fold" inert={!open} aria-hidden={!open}>
        <div className="records-month-clip">
          <div className="records-month-content">{children}</div>
        </div>
      </div>
    </div>
  );
}

function RecordsBrowser({
  entryType,
  records,
  partnerName,
  open,
  type,
  person,
  personDirection,
  search,
  visibleLimit,
  photoPreview,
  onClose,
  onTypeChange,
  onPersonChange,
  onSearchChange,
  onLoadMore,
  onPhotoOpen,
  onPhotoClose,
  onAdd,
  onOpenDate,
}: {
  records: RecordsViewModel;
  partnerName: string;
  open: boolean;
  entryType: RecordType;
  type: RecordType;
  person: RecordPerson;
  personDirection: 'next' | 'previous' | null;
  search: string;
  visibleLimit: number;
  photoPreview: RecordItem | null;
  onClose: () => void;
  onTypeChange: (value: RecordType) => void;
  onPersonChange: (value: RecordPerson) => void;
  onSearchChange: (value: string) => void;
  onLoadMore: () => void;
  onPhotoOpen: (value: RecordItem) => void;
  onPhotoClose: () => void;
  onAdd: (value: 'notes' | 'photos') => void;
  onOpenDate: (date: string) => void;
}) {
  const source = type === 'plans' ? records.plans : records[type][person];
  const filtered = useMemo(() => source
    .filter((record) => `${record.date} ${record.title} ${record.detail ?? ''} ${record.status ?? ''}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date)), [source, search]);
  const visible = filtered.slice(0, visibleLimit);
  const groups = visible.reduce<Record<string, RecordItem[]>>((result, record) => {
    const month = record.date.slice(0, 7);
    (result[month] ??= []).push(record);
    return result;
  }, {});
  const typeNames: Record<RecordType, string> = { plans: '共同安排', notes: '文字记录', photos: '照片回忆' };
  const recordName = type === 'plans' ? '共同安排' : type === 'notes' ? '文字记录' : '照片回忆';
  const formatDateLabel = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
  const statusTone = (status?: string) => status === '已确定' ? ' confirmed' : status === '等待确认' ? ' pending' : '';

  return (
    <section
      className={`records-browser ${open ? 'open' : ''}`}
      inert={!open}
      data-entry={entryType}
      aria-hidden={!open}
      aria-label="记录浏览器"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="records-browser-inner" role="dialog" aria-modal="true" aria-labelledby="records-title">
        <header className="records-browser-header">
          <button className="records-back" type="button" aria-label="返回我的页面" onClick={onClose}>‹</button>
          <div className="records-browser-heading"><p>留在一起的日子</p><h2 id="records-title">{typeNames[type]}</h2></div>
          {type !== 'plans' && person === 'mine' && <button className="records-add" type="button" aria-label={`添加${type === 'notes' ? '文字记录' : '照片'}`} title="添加记录" onClick={() => onAdd(type)}>+</button>}
          <span className="records-browser-count">{filtered.length} 条</span>
        </header>
        <div className="records-controls">
          <div className="records-tabs" role="group" aria-label="记录类型">
            {(['plans', 'notes', 'photos'] as RecordType[]).map((item) => <button key={item} type="button" aria-pressed={type === item} onClick={() => onTypeChange(item)}>{item === 'plans' ? '安排' : item === 'notes' ? '文字' : '照片'}</button>)}
          </div>
          <label className="records-search"><span className="visually-hidden">搜索记录</span><input type="search" value={search} placeholder="搜索日期、内容或地点" onChange={(event) => onSearchChange(event.target.value)} /></label>
        </div>
        {type !== 'plans' && <div className="records-person-row">
          <span>正在查看{person === 'mine' ? '自己的' : `${partnerName}的`}{type === 'notes' ? '文字记录' : '照片回忆'}</span>
          <div className="records-people" role="group" aria-label="查看谁的记录">
            <button type="button" aria-pressed={person === 'mine'} onClick={() => onPersonChange('mine')}>我</button>
            <button type="button" aria-pressed={person === 'partner'} onClick={() => onPersonChange('partner')}>{partnerName}</button>
          </div>
        </div>}
        <div key={`${type}-${person}`} className="records-months" data-direction={personDirection ?? undefined} aria-live="polite">
          {Object.entries(groups).map(([month, items], groupIndex) => (
            <RecordMonth key={month} month={month} count={items.length} initiallyOpen={groupIndex === 0}>
                {type === 'notes' && items.map((record, recordIndex) => <article className="records-note" key={`${record.date}-${record.title}`} style={{ '--record-delay': `${Math.min(recordIndex, 5) * 55}ms` } as CSSProperties}><button className="records-date-link" type="button" onClick={() => onOpenDate(record.date)} aria-label={`打开${formatDateLabel(record.date)}当天详情`}><Icon name="calendar" /><time dateTime={record.date}>{formatDateLabel(record.date)}</time><span className="records-date-arrow" aria-hidden="true">›</span></button><p>{record.title}</p></article>)}
                {type === 'plans' && items.map((record, recordIndex) => <article className="records-plan" key={`${record.date}-${record.title}`} style={{ '--record-delay': `${Math.min(recordIndex, 5) * 55}ms` } as CSSProperties}><div className="records-plan-main"><button className="records-date-link" type="button" onClick={() => onOpenDate(record.date)} aria-label={`打开${formatDateLabel(record.date)}当天详情`}><Icon name="calendar" /><time dateTime={record.date}>{formatDateLabel(record.date)}</time><span className="records-date-arrow" aria-hidden="true">›</span></button><strong>{record.title}</strong><small>{record.detail}</small></div><span className={`plan-status${statusTone(record.status)}`}><i />{record.status}</span></article>)}
                {type === 'photos' && <div className="records-photo-grid">{items.map((record, photoIndex) => <div className="records-photo-item" key={`${record.date}-${record.title}`} style={{ '--record-delay': `${Math.min(photoIndex, 5) * 55}ms` } as CSSProperties}><button className="records-photo" type="button" onClick={() => onPhotoOpen(record)} aria-label={`${record.title}，打开照片预览`}><span className="records-photo-thumb" data-tone={photoIndex % 4}>{record.imageUrl && <img src={record.imageUrl} alt={`${record.title}照片缩略图`} loading={photoIndex < 6 ? 'eager' : 'lazy'} decoding="async" fetchPriority={photoIndex < 6 ? 'high' : 'auto'} />}<span>{record.date.slice(5).replace('-', '.')}</span></span><strong>{record.title}</strong></button><button className="records-date-link" type="button" onClick={() => onOpenDate(record.date)} aria-label={`打开${formatDateLabel(record.date)}当天详情`}><Icon name="calendar" /><time dateTime={record.date}>{formatDateLabel(record.date)}</time><span className="records-date-arrow" aria-hidden="true">›</span></button></div>)}</div>}
            </RecordMonth>
          ))}
        </div>
        {filtered.length === 0 && <div className="records-empty">{source.length ? '没有找到符合条件的记录' : `还没有${recordName}`}</div>}
        <div className="records-load-row"><button className="records-load" type="button" hidden={filtered.length <= visibleLimit} onClick={onLoadMore}>加载更早记录</button></div>
      </div>
      {photoPreview?.imageUrl && <PhotoViewer key={photoPreview.imageUrl} src={photoPreview.imageUrl} alt={photoPreview.title} onClose={onPhotoClose} />}
    </section>
  );
}

function LegendMark({ kind, label }: { kind: DateMark; label: string }) {
  return <span className="legend-item"><i className={`legend-mark ${kind}`} />{label}</span>;
}

function YearView({ year, selectedDate, todayDate, marks: viewMarks, onSelect }: { year: number; selectedDate: string; todayDate: string; marks: Record<string, ViewCalendarMark>; onSelect: (date: string) => void }) {
  return (
    <div className="year-view">
      {monthNames.map((name, month) => (
        <section className="year-month" key={name}>
          <button type="button" className="year-month-title" onClick={() => onSelect(formatDate(year, month, 1))}><strong>{name}</strong><span>›</span></button>
          <div className="year-grid">
            {weekdays.map((weekday) => <span className="year-weekday" key={weekday}>{weekday}</span>)}
            {getMonthDays(year, month).map((item) => {
              const mark = viewMarks[item.date];
              const memoryMarks = mark?.marks.filter((kind) => kind === 'memory-mine' || kind === 'memory-partner' || kind === 'memory') ?? [];
              const otherMarks = mark?.marks.filter((kind) => kind !== 'memory-mine' && kind !== 'memory-partner' && kind !== 'memory') ?? [];
              return <button type="button" key={item.date} disabled={item.muted} className={`${item.muted ? 'muted' : ''} ${selectedDate === item.date ? 'selected' : ''} ${todayDate === item.date ? 'today' : ''} ${mark?.primary ?? ''}`} onClick={() => onSelect(item.date)}>{item.day}{mark && <span className="year-dots" aria-hidden="true">{otherMarks.map((kind) => <i className={`year-dot ${kind}`} key={kind} />)}{memoryMarks.map((kind) => <i className={`year-dot ${kind}`} key={kind} />)}</span>}</button>;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
