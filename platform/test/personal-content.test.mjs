import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {sanitizeFacebookText,normalizeHashtags,parsePersonalContent,assembleCaption,lintPersonalDraft,generatePersonalContent,nextCourseLesson,courseLevelForLesson,personalNewsRelevance,pickPersonalNewsStory,personalContentPrompt,personalSystemPrompt,PERSONAL_TOPIC_PILLARS,inferPersonalLanguage,canAutoPublishPersonalPost,estimateTokens,planPersonalCategory,personalCategoryForArticle,islamicReferenceForIndex} from '../server/personal-content.mjs';
import {captionLanguageWarnings} from '../server/caption-generation.mjs';
import {relevantJournalTopic,relevantTechProduct} from '../server/journal-research.mjs';
import {stripMarkdownEmphasis,isPlaceholderTitle} from '../server/public-copy.mjs';
import {renderCreative,rasterImage} from '../server/creative.mjs';
import {workflowPublicationProblem} from '../shared/content-workflow.mjs';

const valid={
 mode:'TECH_FIX',grounding_status:'general_tech',post_title:'Fix a slow laptop safely',
 source_url:null,course_meta:{subject:null,week:null,lesson_number:null,total_planned_lessons:90},
 image_spec:{aspect_ratio:'1:1',visual_concept:'Dark desk with a laptop and soft blue light, editorial photography',headline_overlay:'Speed up safely',subline_overlay:'Five checks that help',footer_badge:'Hossain Billal • CSE & Tech'},
 caption:{hook:'Your old laptop is not dead yet.',body_points:['**Back up** files first.','Remove startup apps you do not need.','Check storage and thermal dust.'],takeaway:'Measure before and after: small steady fixes beat risky tweaks.',cta_question:'Which step helped your laptop most?',hashtags:['#LearnToCode','#Productivity','#CSELife']},
};
const page={name:'Hossain Billal',language:'Bilingual-Mix',entity_type:'PERSONAL_PROFILE',destination_type:'facebook_profile',profile_config:{content_workflow:'PHOTO_CAPTION',language_mode:'DUAL_BILINGUAL',primary_language:'bn',languages:['bn','en'],domain_preset:'ISLAMIC_SCIENCE_AI',grounding:{references:[],topic_pillars:['AI/Tech']}},creative_policy:{}};

test('sanitizer strips Markdown emphasis but preserves intra-word identifiers',()=>{
 assert.equal(stripMarkdownEmphasis('the *nafs* and **control** of _habits_'), 'the nafs and control of habits');
 assert.equal(sanitizeFacebookText('# Heading\n> quoted *word*\n\n\ntext'), 'Heading\nquoted word\n\ntext');
 assert.equal(stripMarkdownEmphasis('keep content_workflow intact'), 'keep content_workflow intact');
 assert.equal(isPlaceholderTitle('My content routine'), true);
 assert.equal(isPlaceholderTitle('Fix a slow laptop safely'), false);
});

test('hashtags are normalized to clean unique CamelCase tags',()=>{
 assert.deepEqual(normalizeHashtags(['LearnToCode','learntocode','#CSE_Life ','#2026Goals','#98Tools','#Productivity']),['#LearnToCode','#CSELife','#Productivity']);
});

test('structured JSON parses through fences and assembly is plain text',()=>{
 const content=parsePersonalContent('```json\n'+JSON.stringify(valid)+'\n```');
 assert.equal(content.post_title,'Fix a slow laptop safely');
 const caption=assembleCaption(content);
 assert.match(caption,/^Your old laptop is not dead yet\./);
 assert.doesNotMatch(caption,/[*`]/u);
 assert.doesNotMatch(caption,/^\d+\.\s/u);
 assert.match(caption,/Back up files first\. Remove startup apps you do not need\./u);
 assert.match(caption,/#LearnToCode #Productivity #CSELife/);
});

test('lint blocks placeholder titles and sales pills outside PROMO',()=>{
 const blocked=lintPersonalDraft({title:'My content routine',caption:'Hello.\n\nMessage us for details\n\n#A #B #C',mode:'TECH_FIX',groundingStatus:'general_tech'});
 assert(blocked.errors.some(e=>/placeholder/u.test(e)));
 assert(blocked.errors.some(e=>/sales pill/u.test(e)));
 const promo=lintPersonalDraft({title:'Real offer today',caption:'Hello.\n\nMessage us for details\n\n#A #B #C',mode:'PROMO',groundingStatus:'general_tech'});
 assert(!promo.errors.some(e=>/sales pill/u.test(e)));
});

test('unverified religious grounding is flagged for human review, never auto-approved',()=>{
 const lint=lintPersonalDraft({title:'Faith and focus',caption:'A reflective note.\n\n#Faith #Focus #Learning',mode:'QURAN_SCIENCE',groundingStatus:'needs_human_ref'});
 assert.equal(lint.needsHumanReview,true);
 assert(lint.warnings.some(w=>/needs_human_ref/u.test(w)));
 const verse=lintPersonalDraft({title:'A verse about patience',caption:'কোরআন patience শেখায়।\n\n#Faith #Focus #Learning',mode:'COSMOS_MIND',groundingStatus:'general_tech'});
 assert.equal(verse.needsHumanReview,true);
});

test('generation repairs invalid JSON once, then saves validated structured content',async()=>{
 const responses=['not json at all',JSON.stringify(valid)];let calls=0;
 const result=await generatePersonalContent({page,post:{title:'',body:'Teach laptop care',type:'original',creative:{ratio:'1:1'}},connection:{},secret:{}},{complete:async()=>responses[calls++]});
 assert.equal(calls,2);
 assert.equal(result.title,'Fix a slow laptop safely');
 assert.equal(result.contentEngine.version,'personal_v1');
 assert.equal(result.creativePatch.cta,'');
 assert.doesNotMatch(result.caption,/Message us for details/u);
 await assert.rejects(()=>generatePersonalContent({page,post:{title:'',body:'x',type:'original',creative:{}},connection:{},secret:{}},{complete:async()=>'still not json'}),/valid structured draft/u);
});

test('lint-blocked drafts are rejected after one repair attempt',async()=>{
 const bad={...valid,post_title:'My content routine'};
 let calls=0;
 await assert.rejects(()=>generatePersonalContent({page,post:{title:'',body:'Teach laptop care',type:'original',creative:{}},connection:{},secret:{}},{complete:async()=>{calls++;return JSON.stringify(bad);}}),/blocked by the lint gate/u);
 assert.equal(calls,2);
});

test('course sequencing plans a multi-month series without repeating numbers',()=>{
 assert.deepEqual(nextCourseLesson({subject:'Math',completedLessons:0}),{subject:'Math',week:1,lesson_number:1,total_planned_lessons:90,complete:false});
 assert.equal(nextCourseLesson({subject:'Math',completedLessons:3}).week,2);
 assert.equal(nextCourseLesson({subject:'Math',completedLessons:89}).lesson_number,90);
 assert.equal(nextCourseLesson({subject:'Math',completedLessons:90}).complete,true);
 assert.match(courseLevelForLesson(85,90),/applied/u);
});

test('personal photocard uses the overlay headline, never the placeholder title or a sales pill',async()=>{
 const background=await sharp({create:{width:600,height:600,channels:3,background:'#10181d'}}).png().toBuffer();
 const image=await renderCreative({page:{name:'Hossain Billal',brand:{name:'Hossain Billal'}},post:{title:'My content routine',caption:'Your old laptop is not dead yet.',creative:{ratio:'1:1',headline:'Speed up safely'},seo:{contentEngine:{version:'personal_v1',mode:'TECH_FIX',imageSpec:valid.image_spec}}},background});
 assert.equal(image.width,1080);
 assert.equal(image.designVersion,'personal-v1');
 assert(image.visibleText.includes('Speed up safely'));
 assert(!image.visibleText.some(t=>/My content routine|Message us for details/u.test(t)));
});

test('newsroom discovery keeps only Tech/IT/AI/Games/Computers relevance',()=>{
 assert.equal(personalNewsRelevance({title:'New AI chip speeds laptops',body:'',category:'general'}),true);
 assert.equal(personalNewsRelevance({title:'কৃত্রিম বুদ্ধিমত্তা টুলে দ্রুত কোড লেখা',body:'',category:'general'}),true);
 assert.equal(personalNewsRelevance({title:'বাংলাদেশে নতুন গেমিং ল্যাপটপ',body:'',category:'technology'}),true);
 assert.equal(personalNewsRelevance({title:'নোবিপ্রবির আইন বিভাগের শিক্ষক বরখাস্ত',body:'বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়ের শিক্ষকদের বিরুদ্ধে অভিযোগ।',category:'education'}),false);
 assert.equal(personalNewsRelevance({title:'New laptop chips arrive',body:'Faster local AI performance.',category:'technology'}),true);
 assert.equal(personalNewsRelevance({title:'Cricket team wins the match',body:'A fine innings sealed the chase.',category:'sports'}),false);
 assert.equal(personalNewsRelevance({title:'Monsoon rain floods the district',body:'Residents moved to shelters.',category:'bangladesh'}),false);
 const picked=pickPersonalNewsStory([{primary:{title:'Cricket result',category:'sports'}},{primary:{title:'OpenAI releases a faster model',category:'general'}}]);
 assert.equal(picked.primary.title,'OpenAI releases a faster model');
 assert.equal(pickPersonalNewsStory([{primary:{title:'Cricket result',category:'sports'}}]),null);
});

test('personal prompt is restructured around edge tech and news analysis, not faith analogies',()=>{
 const prompt=personalContentPrompt({page,post:{body:'Write about Allah and AI'},topic:'Write about Allah and AI',sources:[{title:'AI chip news',url:'https://example.com/ai-chip',excerpt:'A faster chip shipped today.'}]});
 assert.match(prompt,/AI and agentic coding/u);
 assert.match(prompt,/Daily life hacks with tech/u);
 assert.match(prompt,/Computer tips, tricks/u);
 assert.match(prompt,/Never add religious framing/u);
 assert.match(prompt,/QURAN_SCIENCE:/u);
 assert.match(prompt,/essential context from that source/u);
 assert.doesNotMatch(prompt,/Muslim Polymaths/u);
 const system=personalSystemPrompt(page);
 assert.match(system,/Tech Specialist/u);
 assert.doesNotMatch(system,/Combine Islamic learning/u);
 assert.deepEqual(PERSONAL_TOPIC_PILLARS.length>=5,true);
});

test('verified discovery content keeps only the supplied source URL',()=>{
 const content=parsePersonalContent(JSON.stringify({...valid,grounding_status:'verified',source_url:'https://invented.example/story'}),{sources:[{title:'Real',url:'https://example.com/real',primary:true}]});
 assert.equal(content.source_url,'https://example.com/real');
});

test('per-post language: coherent English, Bangla or bilingual personal drafts pass approval',()=>{
 const enPost={seo:{contentEngine:{version:'personal_v1',language:'en'}}};
 const enCaption='AI now runs on your phone or laptop without internet. Local models make offline work reliable for students and rural users alike.';
 assert.deepEqual(captionLanguageWarnings(enCaption,page,{post:enPost}),[]);
 const bnCaption='কম্পিউটারে ধীরগতি হলে প্রথমে স্টার্টআপ অ্যাপ বন্ধ করুন, তারপর স্টোরেজ যাচাই করুন।';
 assert.deepEqual(captionLanguageWarnings(bnCaption,page,{post:{seo:{contentEngine:{version:'personal_v1',language:'bn'}}}}),[]);
 const bothCaption='কম্পিউটার ধীর হলে startup apps বন্ধ করুন। This simple step makes boot faster for daily work.';
 assert.deepEqual(captionLanguageWarnings(bothCaption,page,{post:{seo:{contentEngine:{version:'personal_v1',language:'both'}}}}),[]);
 const legacyEn=captionLanguageWarnings(enCaption,page,{post:{seo:{contentEngine:{version:'personal_v1'}}}});
 assert.deepEqual(legacyEn,[]);
 assert(captionLanguageWarnings(enCaption+' বাংলা একটি বাক্য এখানে যোগ করা হলো।',page,{post:enPost}).some(w=>/English personal post/u.test(w)));
 // Non-personal dual-bilingual pages keep the strict both-languages rule.
 assert(captionLanguageWarnings(enCaption,page).some(w=>/meaningful Bengali and English/u.test(w)));
 assert.equal(inferPersonalLanguage(enCaption),'en');
 assert.equal(inferPersonalLanguage(bnCaption),'bn');
 assert.equal(inferPersonalLanguage(bothCaption),'both');
 const parsed=parsePersonalContent(JSON.stringify(valid));
 assert.equal(parsed.language,'en');
 const lint=lintPersonalDraft({title:'Edge AI phones',caption:enCaption,mode:'TECH_FIX',groundingStatus:'general_tech',language:'en',hashtags:['#EdgeAI','#LocalAI','#TinyML']});
 assert(!lint.warnings.some(w=>/Bengali and English prose/u.test(w)));
});

test('personal tech-news discovery posts use the NobleSeek news card without a website domain',async()=>{
 const photo=await sharp({create:{width:800,height:600,channels:3,background:'#33535e'}}).png().toBuffer();
 const post={title:'AI on Edge Devices Now',caption:'AI now runs on your phone or laptop — no internet needed',type:'image',created_at:new Date().toISOString(),creative:{ratio:'1:1',style:'editorial',sourceImage:'https://example.com/photo.jpg'},seo:{category:'technology',contentEngine:{version:'personal_v1',mode:'TECH_FIX',language:'en',discovery:{sourceTitle:'Edge AI story',category:'technology'}}}};
 const image=await renderCreative({page:{name:'Hossain Billal',brand:{name:'Hossain Billal'},language:'Bilingual-Mix',timezone:'Asia/Dhaka'},post,sourcePhoto:photo});
 assert.equal(image.designVersion,'personal-cover-v1');
 assert(image.visibleText.includes('AI on Edge Devices Now'));
 assert(!image.visibleText.some(t=>/Tech Update|টেক আপডেট/u.test(t)));
 assert(image.visibleText.includes('Technology'));
 assert(!image.visibleText.some(t=>/example\.com|nobleseek|fabrything/u.test(t)));
 assert.equal(image.sourcePhotoUsed,true);
});

test('numbered-list scaffolding and JSON fragments are lint blockers for personal captions',()=>{
 const lint=lintPersonalDraft({title:'Agent workflows',caption:'Agents help teams.\n\n1. Firstly, plan the task.\n2. Secondly, run it.\n\n#AI #Coding #Tools',mode:'TECH_FIX',groundingStatus:'general_tech',language:'en'});
 assert(lint.errors.some(e=>/numbered-list scaffolding/u.test(e)));
 const leak=lintPersonalDraft({title:'Agent workflows',caption:'Agents help teams and the result was paramount."}}, more.\n\n#AI #Coding #Tools',mode:'TECH_FIX',groundingStatus:'general_tech',language:'en'});
 assert(leak.errors.some(e=>/JSON fragments/u.test(e)));
});

test('journal relevance is technological products only, not body-keyword incidents',()=>{
 assert.equal(relevantJournalTopic('New wireless gaming mouse with 8K polling'),true);
 assert.equal(relevantJournalTopic('University lecturers dismissed amid political allegations'),false);
 assert.equal(relevantTechProduct({title:'Wireless mechanical keyboard',attributes:{category:'Keyboards & Mice'}}),true);
 assert.equal(relevantTechProduct({title:'Vitamin C face wash',attributes:{category:'Beauty & Health'}}),false);
 assert.equal(relevantTechProduct({title:'Bluetooth earbuds pro',attributes:{category:'Earbuds & Headphones'}}),true);
});

test('tiny body points are dropped instead of failing structured validation',()=>{
 const parsed=parsePersonalContent(JSON.stringify({...valid,caption:{...valid.caption,body_points:['Back up files first.','x','Remove startup apps.','']}}));
 assert.deepEqual(parsed.caption.body_points,['Back up files first.','Remove startup apps.']);
});

test('category label follows actual content when the model drifts from the assignment',async()=>{
 const assignment={slug:'modern-tech',label:'Modern Technologies & Today in Tech',mode:'TECH_FIX'};
 const result=await generatePersonalContent({page,post:{title:'',body:'topic',type:'image',creative:{ratio:'1:1'}},connection:{config:{contextTokens:8192}},secret:{},categoryAssignment:assignment},{complete:async()=>JSON.stringify({...valid,post_title:'AI Agent Debugging Tips',caption:{...valid.caption,hook:'Debugging agents step by step.',body_points:['Agent logs reveal decisions.','Agent tools need guardrails.','Agent tests catch loops.']}})});
 assert.equal(result.contentEngine.category.slug,'ai-agents');
 assert(result.warnings.some(w=>/drifted from assigned modern-tech/u.test(w)));
});

test('Islamic posts use the light quote photocard with reference and no CSE/Tech text',async()=>{
 const image=await renderCreative({page:{name:'Hossain Billal',brand:{name:'Hossain Billal'}},post:{title:'Hope after hardship',caption:'quote',creative:{ratio:'1:1',headline:'Do not lose heart'},seo:{contentEngine:{version:'personal_v1',mode:'QURAN_SCIENCE',language:'bn',imageSpec:{...valid.image_spec,headline_overlay:'Do not lose heart',reference_overlay:'Surah Al-Imran 3:139'}}}}});
 assert.equal(image.designVersion,'personal-islamic-v1');
 assert(image.visibleText.includes('Do not lose heart'));
 assert(image.visibleText.includes('Surah Al-Imran 3:139'));
 assert(!image.visibleText.some(t=>/CSE|Tech Update/u.test(t)));
});

test('automatic publishing is attempted only for approved, clean, substantive personal posts',()=>{
 const base={caption:'x'.repeat(80),version:2,approved_version:2,seo:{contentEngine:{version:'personal_v1',needsHumanReview:false,lintErrors:[]}}};
 assert.equal(canAutoPublishPersonalPost(base),true);
 assert.equal(canAutoPublishPersonalPost({...base,approved_version:1}),false);
 assert.equal(canAutoPublishPersonalPost({...base,seo:{safety:{requiresHuman:true}}}),false);
 assert.equal(canAutoPublishPersonalPost({...base,seo:{contentEngine:{version:'personal_v1',needsHumanReview:true,lintErrors:[]}}}),false);
 assert.equal(canAutoPublishPersonalPost({...base,seo:{contentEngine:{version:'personal_v1',needsHumanReview:false,lintErrors:['bad']}}}),false);
 assert.equal(canAutoPublishPersonalPost({...base,caption:'short'}),false);
});

test('discovery prompts are trimmed to fit a 4096-token context with a capped output',async()=>{
 const hugeSource={title:'Edge AI chip launch',url:'https://example.com/edge-ai',excerpt:'কৃত্রিম বুদ্ধিমত্তা '.repeat(1200)};
 let seenPrompt='',seenConnection=null;
 const result=await generatePersonalContent({page,post:{title:'',body:'Analyse this technology news story. '+'খবর '.repeat(800),type:'image',source_url:'https://example.com/edge-ai',creative:{ratio:'1:1'},seo:{research:{sources:[hugeSource,{...hugeSource,url:'https://example.com/second'}]}}},connection:{config:{contextTokens:4096,maxOutputTokens:1800}},secret:{}},{complete:async(connection,secret,prompt)=>{seenConnection=connection;seenPrompt=prompt;return JSON.stringify({...valid,grounding_status:'verified',source_url:'https://example.com/edge-ai'});}});
 assert.equal(result.title,'Fix a slow laptop safely');
 assert(seenConnection.config.maxOutputTokens<=1200,'output must be capped for the JSON contract');
 const budget=4096-Math.min(1800,1200)-256;
 assert(estimateTokens(seenPrompt)<=budget+400,`prompt estimate ${estimateTokens(seenPrompt)} exceeds budget ${budget}`);
 assert(seenPrompt.length<9000);
});

test('AVIF source photos from news feeds are accepted as raster images',()=>{
 const avif=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypavif')]);
 assert.equal(rasterImage(avif),true);
 assert.equal(rasterImage(Buffer.from('not an image')),false);
});

test('category rotation avoids repeating the last category and breaks AI-agent dominance',()=>{
 assert.equal(planPersonalCategory([]).slug,'modern-tech');
 assert.equal(planPersonalCategory(['modern-tech']).slug,'ai-tools');
 assert.equal(planPersonalCategory(['modern-tech','ai-tools','tips-tricks']).slug,'problem-solving');
 const manyAgents=Array(12).fill('ai-agents');
 assert.notEqual(planPersonalCategory(manyAgents).slug,'ai-agents');
 assert.equal(personalCategoryForArticle({title:'New chip makes phones faster',body:''}).slug,'modern-tech');
 assert.equal(personalCategoryForArticle({title:'Low-cost startup hits record sales',body:''}).slug,'entrepreneurship');
 assert.equal(personalCategoryForArticle({title:'Mosque announces Quran study circle',body:''}).slug,'islamic');
});

test('Islamic assignment supplies a verified reference and forces QURAN_SCIENCE mode',async()=>{
 let seenPrompt='';
 const categoryAssignment={slug:'islamic',label:'Faith & Reflection',mode:'QURAN_SCIENCE',reference:islamicReferenceForIndex(0)};
 const result=await generatePersonalContent({page,post:{title:'',body:'Write a reflection on patience',type:'image',creative:{ratio:'1:1'}},connection:{config:{contextTokens:8192}},secret:{},categoryAssignment},{complete:async(conn,secret,prompt)=>{seenPrompt=prompt;return JSON.stringify({...valid,mode:'TECH_FIX',grounding_status:'general_tech',image_spec:{...valid.image_spec,reference_overlay:''}});}});
 assert.match(seenPrompt,/Category assignment \(use exactly\): Faith & Reflection/u);
 assert.match(seenPrompt,/VERIFIED_REFERENCE supplied/u);
 assert.equal(result.contentEngine.category.slug,'islamic');
 assert.equal(result.contentEngine.mode,'QURAN_SCIENCE');
 assert.equal(result.structured.image_spec.reference_overlay,'Surah Ash-Sharh 94:6');
});

test('personal discovery photocards use the cover style with a source card and no pill text',async()=>{
 const photo=await sharp({create:{width:1000,height:800,channels:3,background:'#264653'}}).png().toBuffer();
 const post={title:'Edge AI chips reach phones',caption:'x',type:'image',created_at:new Date().toISOString(),creative:{ratio:'1:1'},seo:{category:'technology',contentEngine:{version:'personal_v1',mode:'TECH_FIX',language:'en',discovery:{sourceTitle:'Edge AI chip launch',category:'technology',feedName:'The Verge'}},research:{sources:[{title:'Edge AI chip launch',url:'https://www.theverge.com/example'}]}}};
 const image=await renderCreative({page:{name:'Hossain Billal',brand:{name:'Hossain Billal'},language:'Bilingual-Mix',timezone:'Asia/Dhaka'},post,sourcePhoto:photo});
 assert.equal(image.designVersion,'personal-cover-v1');
 assert(image.visibleText.includes('Edge AI chips reach phones'));
 assert(!image.visibleText.some(t=>/Tech Update|টেক আপডেট/u.test(t)));
});

test('text-only fallback drafts may be approved without a photocard asset',()=>{
 const post={type:'image',caption:'Ready text.',creative:{},seo:{contentEngine:{version:'personal_v1',textOnlyFallback:true}}};
 assert.equal(workflowPublicationProblem({kind:'creator',destination_type:'facebook_profile',profile_config:{content_workflow:'PHOTO_CAPTION'}},post),null);
 const blocked={...post,seo:{contentEngine:{version:'personal_v1'}}};
 assert.match(workflowPublicationProblem({kind:'creator',destination_type:'facebook_profile',profile_config:{content_workflow:'PHOTO_CAPTION'}},blocked),/photo before publishing/u);
});
