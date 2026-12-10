import { useApp } from './app/ctx';
import { useRoute } from './app/router';
import { Cases } from './screens/Cases';
import { CaseFileScreen } from './screens/CaseFile';
import { CompareScreen } from './screens/Compare';
import { Contracts } from './screens/Contracts';
import { Create } from './screens/Create';
import { DisputeScreen } from './screens/Dispute';
import { HubScreen } from './screens/Hub';
import { Login } from './screens/Login';
import { ProtocolScreen } from './screens/Protocol';
import { RecordScreen } from './screens/Record';
import { SettlementScreen } from './screens/Settlement';
import { SyncScreen } from './screens/Sync';
import { TermsScreen } from './screens/Terms';
import { Tools } from './screens/Tools';
import { Redirect } from './screens/common';
import { Shell } from './ui/Shell';
import { Empty } from './ui/atoms';

export function App() {
  const s = useApp();
  const route = useRoute();

  if (!s.ready) {
    return (
      <Shell bare title="DriveFair" sub="جارٍ التحميل…">
        <span className="sr">جارٍ التحميل</span>
      </Shell>
    );
  }

  // غير المسجّل لا يرى إلا شاشة الدخول
  if (!s.userId && route.name !== 'login') return <Redirect to="/login" />;

  switch (route.name) {
    case 'login':
      return <Login />;
    case 'contracts':
      return <Contracts />;
    case 'new':
      return <Create />;
    case 'sync':
      return <SyncScreen />;
    case 'tools':
      return <Tools />;
    case 'cases':
      return <Cases />;
    case 'case':
      return <CaseFileScreen id={route.id} />;
    case 'contract': {
      switch (route.sub) {
        case 'hub':
          return <HubScreen id={route.id} />;
        case 'terms':
          return <TermsScreen id={route.id} />;
        case 'handover':
          return <ProtocolScreen id={route.id} stage="handover" />;
        case 'return':
          return <ProtocolScreen id={route.id} stage="return" />;
        case 'compare':
          return <CompareScreen id={route.id} />;
        case 'settlement':
          return <SettlementScreen id={route.id} />;
        case 'dispute':
          return <DisputeScreen id={route.id} />;
        case 'record':
          return <RecordScreen id={route.id} />;
      }
      return null;
    }
    default:
      return (
        <Shell title="الصفحة غير موجودة" back="/contracts" hideDock>
          <Empty icon="info" title="لا توجد هذه الصفحة" sub="ارجع إلى قائمة العقود." />
        </Shell>
      );
  }
}
