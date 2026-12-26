import { BrowserRouter as Router, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import {lazy,Suspense} from 'react';
import TypesetterView from './views/TypesetterView';
import LoginView from './views/LoginView';
import AccountView from './views/AccountView';
import PlannedFeatureView from './views/PlannedFeatureView';
import FeishuCallbackView from './views/FeishuCallbackView';
import { RouteLoadingScreen } from './components/ui/RouteLoadingScreen';
import {accountsEnabled,articlesEnabled,diagnosticsEnabled,feishuEnabled,phaseTwoEnabled} from './services/releaseScope';
import {useDraftOwner,useTopicDraftOwner} from './services/useDraftOwner';
import {readTopicDraft,topicDraftScope} from './services/topicDraft';

const VideoCompareView = lazy(() => import('./views/VideoCompareView'));
const PoseLibraryView = lazy(() => import('./features/poses/PoseLibraryView'));
const HuchuanView = lazy(() => import('./features/huchuan/HuchuanView'));
const AiSitesView = lazy(() => import('./features/aiSites/AiSitesView'));
const RelaxView = lazy(() => import('./features/relax/RelaxView'));
const ResearchView = phaseTwoEnabled ? lazy(() => import('./features/discovery/ResearchView')) : null;
const ArticlesView = articlesEnabled ? lazy(() => import('./features/articles/ArticlesView')) : null;
const AdminView = diagnosticsEnabled ? lazy(() => import('./views/AdminView')) : null;

function TypesetterRoute({owner}:{owner:string}){
  const [params]=useSearchParams();
  const topicOwner=useTopicDraftOwner();
  const topicId=phaseTwoEnabled?params.get('topic'):null;
  const topic=topicId?readTopicDraft(localStorage,topicOwner,topicId):null;
  if(topicId&&!topic)return <Navigate to="/" replace />;
  const scope=topic?topicDraftScope(topicOwner,topic.id):owner;
  return <TypesetterView key={scope} draftOwner={scope} accountOwner={owner} topicDraft={topic}/>;
}

export default function App() {
  const owner=useDraftOwner();
  return (
    <Router>
      <Routes>
        <Route path="/" element={<TypesetterRoute owner={owner}/>} />
        {ResearchView && <>
          <Route path="/discovery" element={<Suspense fallback={<RouteLoadingScreen title="正在打开爆文发现" />}><ResearchView key={owner} mode="discovery" /></Suspense>} />
          <Route path="/topics" element={<Suspense fallback={<RouteLoadingScreen title="正在打开我的选题" />}><ResearchView key={owner} mode="topics" /></Suspense>} />
          <Route path="/topics/:id" element={<Suspense fallback={<RouteLoadingScreen title="正在打开我的选题" />}><ResearchView key={owner} mode="topics" /></Suspense>} />
        </>}
        {!ResearchView && <>
          <Route path="/discovery" element={<PlannedFeatureView feature="discovery" />} />
          <Route path="/topics" element={<PlannedFeatureView feature="topics" />} />
          <Route path="/topics/:id" element={<PlannedFeatureView feature="topics" />} />
        </>}
        <Route path="/login" element={accountsEnabled ? <LoginView /> : <PlannedFeatureView feature="account" />} />
        <Route path="/register" element={accountsEnabled ? <Navigate to="/login" replace /> : <PlannedFeatureView feature="account" />} />
        <Route path="/account" element={accountsEnabled ? <AccountView key={owner}/> : <PlannedFeatureView feature="account" />} />
        <Route path="/articles" element={ArticlesView ? <Suspense fallback={<RouteLoadingScreen title="正在打开我的文章" />}><ArticlesView key={owner}/></Suspense> : <PlannedFeatureView feature="articles" />} />
        <Route path="/admin" element={AdminView ? <Suspense fallback={<RouteLoadingScreen title="正在打开配置与诊断" />}><AdminView /></Suspense> : <Navigate to="/" replace />} />
        <Route path="/feishu/callback" element={feishuEnabled ? <FeishuCallbackView /> : <PlannedFeatureView feature="feishu" />} />
        <Route path="/video-compare" element={<Suspense fallback={<RouteLoadingScreen title="正在打开视频对比" subtitle="准备视频预览与导出引擎…" />}><VideoCompareView /></Suspense>} />
        <Route path="/poses" element={<Suspense fallback={<RouteLoadingScreen title="正在打开姿势参考库" subtitle="加载 3D 姿势模型与图库…" />}><PoseLibraryView /></Suspense>} />
        <Route path="/huchuan" element={<Suspense fallback={<RouteLoadingScreen title="正在打开跨端互传" subtitle="连接传输通道中…" />}><HuchuanView /></Suspense>} />
        <Route path="/ai-sites" element={<Suspense fallback={<RouteLoadingScreen title="正在打开 AI 网站" subtitle="整理精选 AI 导航资源…" />}><AiSitesView /></Suspense>} />
        <Route path="/relax" element={<Suspense fallback={<RouteLoadingScreen title="正在打开轻松一刻" subtitle="准备小游戏大厅中…" />}><RelaxView /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
