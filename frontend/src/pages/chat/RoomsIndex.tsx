import { ChatShell, EmptyPane } from '@/components/ChatPanes';
import { RoomsListPane } from './RoomsListPane';

export default function RoomsIndex() {
  return (
    <ChatShell showListOnMobile list={<RoomsListPane />}>
      <EmptyPane text="Pick a room to open it." />
    </ChatShell>
  );
}
