import importlib.util,json,sys,types,unittest
from unittest.mock import patch
import worker

class PublicProtocol(unittest.TestCase):
    def test_invalid_scope_never_imports_or_fetches(self):
        for provider in worker.MODULES:
            for req in [{},{'source':'private','operation':'fetch'},{'source':'youtube','operation':'fetch','postId':'../../etc/passwd'},{'source':'youtube','operation':'fetch','postId':'3XFODda6YXo','cursor':'foreign'}]:
                self.assertEqual('GatewayUnsupportedScope',worker.execute(provider,req)['errorCode'])
    def test_canonical_parent_quote_and_timestamp(self):
        row=worker.content('3XFODda6YXo',cid='root.reply',parent='root',body='AWS bị lỗi <b>nguyên văn</b>',published=1_700_000_000)
        self.assertEqual('youtube:c_root',row['parentId']);self.assertEqual('AWS bị lỗi <b>nguyên văn</b>',row['body'])
        self.assertIsNone(worker.timestamp('2 months ago'));self.assertIsNone(worker.number('2K'))
        with self.assertRaises(worker.CrawlError):worker.content('3XFODda6YXo',cid='bad/id')
    def test_meter_cannot_retry_after_access_denial_or_request_cap(self):
        for status in (401,403,429):
            meter=worker.Meter(limit=1,interval=0);meter.take()
            with self.assertRaises(worker.CrawlError):meter.check(status)
            with self.assertRaises(worker.CrawlError):meter.take()
            self.assertEqual(1,meter.used)
        meter=worker.Meter(limit=2,interval=0);meter.take();meter.take()
        with self.assertRaises(worker.CrawlError):meter.take()
        self.assertEqual(2,meter.used)
    def test_protocol_accounts_success_and_failure_without_raw_exception(self):
        request={'source':'youtube','operation':'search','query':'AWS','limit':2}
        def fail(request,meter):meter.take();raise RuntimeError('DO-NOT-LEAK-token')
        with patch.object(worker,'discover',fail):result=worker.execute('ddgs',request)
        self.assertEqual(1,result['usage']['upstreamRequests']);self.assertNotIn('DO-NOT-LEAK',json.dumps(result))
    def test_server_remaining_budget_is_a_hard_worker_cap(self):
        def fetch(request,meter):meter.interval=0;meter.take();meter.take()
        with patch.object(worker,'youtube_comments',fetch):result=worker.execute('youtube-comments',{'source':'youtube','operation':'fetch','postId':'3XFODda6YXo','maxRequests':1})
        self.assertEqual('REQUEST_BUDGET',result['errorCode']);self.assertEqual(1,result['usage']['upstreamRequests']);self.assertEqual(1,result['usage']['limit'])
    @unittest.skipUnless(importlib.util.find_spec('ddgs'),'isolated DDGS SDK')
    def test_real_ddgs_class_is_metered_and_filters_external_links(self):
        from ddgs.ddgs import DDGS
        class Client:
            def request(self,*a,**k):return types.SimpleNamespace(status_code=200)
        engine=types.SimpleNamespace(http_client=Client())
        def search(sdk,query,**kwargs):
            self.assertEqual('bing,brave,google',kwargs['backend']);self.assertIsNone(sdk._proxy)
            sdk._get_engines('text','bing')[0].http_client.request('GET','https://public.example')
            return [{'href':'https://evil.example/watch?v=3XFODda6YXo'},{'href':'https://youtube.com/watch?v=3XFODda6YXo','title':'AWS'},{'href':'https://youtu.be/3XFODda6YXo'}]
        with patch.object(DDGS,'_get_engines',return_value=[engine]),patch.object(DDGS,'text',search):
            meter=worker.Meter(interval=0);result=worker.discover({'source':'youtube','operation':'search','query':'AWS','limit':2},meter)
        self.assertEqual(1,meter.used);self.assertEqual(1,len(result['search']['urls']));self.assertFalse(result['complete'])
    @unittest.skipUnless(importlib.util.find_spec('youtube_comment_downloader'),'isolated comment SDK')
    def test_comment_sdk_request_guard_retains_root_and_partial_on_budget(self):
        from youtube_comment_downloader import YoutubeCommentDownloader
        class Response:
            status_code=200
            text='<meta property="og:title" content="AWS">'
            def iter_content(self,size):yield self.text.encode()
            def close(self):pass
        def comments(sdk,video,**kwargs):
            self.assertEqual(0,kwargs['sleep']);sdk.session.get('https://www.youtube.com/watch?v='+video)
            yield {'cid':'root','text':'Trích dẫn AWS','author':'Người dùng'}
            sdk.session.get('https://www.youtube.com/next')
        with patch('requests.sessions.Session.request',return_value=Response()),patch.object(YoutubeCommentDownloader,'get_comments',comments):
            meter=worker.Meter(limit=1,interval=0);result=worker.youtube_comments({'source':'youtube','operation':'fetch','postId':'3XFODda6YXo'},meter)
        self.assertEqual('GatewayRequestBudget',result['page']['warning']);self.assertEqual(2,len(result['page']['contents']));self.assertEqual('Trích dẫn AWS',result['page']['contents'][1]['body'])
    @unittest.skipUnless(importlib.util.find_spec('yt_dlp'),'isolated yt-dlp SDK')
    def test_yt_dlp_real_sdk_options_skip_media_and_preserve_reply_identity(self):
        from yt_dlp import YoutubeDL
        def extract(sdk,url,download):
            self.assertFalse(download);self.assertTrue(sdk.params['skip_download']);self.assertTrue(sdk.params['getcomments']);self.assertEqual({},sdk.params['js_runtimes'])
            return {'id':'3XFODda6YXo','title':'AWS','comments':[{'id':'one','text':'Cần hỗ trợ','parent':'root'},{'id':'one.reply','parent':'one','text':'Tôi cũng gặp lỗi'}]}
        with patch.object(YoutubeDL,'extract_info',extract):result=worker.yt_dlp({'source':'youtube','operation':'fetch','postId':'3XFODda6YXo'},worker.Meter(interval=0))
        self.assertEqual('youtube:c_one',result['page']['contents'][2]['parentId']);self.assertIsNotNone(result['page']['warning'])

if __name__=='__main__':unittest.main()
