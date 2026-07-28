import { ChatShell, EmptyPane } from '@/components/ChatPanes';
import { DMsListPane } from './DMsListPane';

export default function DMsIndex() {
  return (
    <ChatShell showListOnMobile list={<DMsListPane />}>
      <EmptyPane text="Pick a conversation, or start a new one." />
    </ChatShell>
  );
}
