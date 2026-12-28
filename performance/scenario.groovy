import java.net.http.*
import java.time.Duration
import groovy.json.JsonSlurper
import java.security.MessageDigest
import java.nio.file.Files
import static java.net.http.HttpRequest.BodyPublishers.*

def label = SampleResult.sampleLabel
def client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build()
def request = { url -> HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMinutes(15)) }
def send = { builder, expected ->
    def response = client.send(builder.build(), HttpResponse.BodyHandlers.ofString())
    SampleResult.responseCode = response.statusCode().toString()
    if(response.statusCode()!=expected) throw new IOException('HTTP '+response.statusCode())
    response
}
def form = { fields -> fields.collect{k,v -> k+'='+URLEncoder.encode(v.toString(),'UTF-8')}.join('&') }
def post = { url, fields -> request(url).header('Content-Type','application/x-www-form-urlencoded').POST(ofString(form(fields))) }
def json = { r -> new JsonSlurper().parseText(r.body()) }
def slot = ctx.threadNum
def key = 'access.'+slot
def jobs = 'http://127.0.0.1:8081/api/detections/jobs'
try {
    if(label=='PKCE'){
        def base='http://localhost:8180/realms/olivesmart/protocol/openid-connect/'
        def verifier=UUID.randomUUID().toString()+UUID.randomUUID()
        def challenge=Base64.urlEncoder.withoutPadding().encodeToString(MessageDigest.getInstance('SHA-256').digest(verifier.bytes))
        def common=[client_id:'olivesmart-frontend',redirect_uri:'http://localhost:5173/']
        def state=UUID.randomUUID().toString()
        def page=send(request(base+'auth?'+form(common+[response_type:'code',scope:'openid',state:state,code_challenge:challenge,code_challenge_method:'S256'])),200)
        def action=org.jsoup.Jsoup.parse(page.body()).select('form#kc-form-login').attr('action')
        assert action.startsWith('http://localhost:8180/realms/olivesmart/')
        def cookies=page.headers().allValues("set-cookie").collect{it.split(";",2)[0]}.join("; ")
        def login=send(post(action,[username:System.getenv('JM_USER')+slot,password:System.getenv('JM_PASSWORD')]).header('Cookie',cookies),302)
        def redirect=URI.create(login.headers().firstValue('location').get())
        def params=redirect.query.split('&').collectEntries{it.split('=',2).toList()}
        if(params.state!=state || !params.code) throw new IOException('callback')
        def token=json(send(post(base+'token',common+[code:params.code,code_verifier:verifier,grant_type:'authorization_code']),200)).access_token
        if(!token) throw new IOException('token')
        props.put(key,token)
        return
    }
    def api={ url -> request(url).header('Authorization','Bearer '+props.get(key)) }
    if(label=='Attente'){
        for(int i=0;i<120;i++){
            def job=json(send(api(jobs+'/'+vars.get('job')),200))
            if(job.status=='COMPLETED' && job.result.count>0 && job.result.count==job.result.detections.size()) return
            if(job.status=='FAILED') break
            Thread.sleep(1000)
        }
        throw new IOException('job')
    }
    def count=label=='Upload'
    def boundary='olive'+UUID.randomUUID()
    def body=new ByteArrayOutputStream()
    def put={ String s -> body.write(s.getBytes('UTF-8')) }
    def part={ name -> put('--'+boundary+'\r\nContent-Disposition: form-data; name="'+name+'"') }
    def parcel='jm-'+UUID.randomUUID()
    part('parcelId')
    put('\r\n\r\n'+parcel+'\r\n')
    if(!count){
        part('treeId')
        put('\r\n\r\narbre-test-01\r\n')
    }
    (count?['JM_AERIAL']:['JM_ONE','JM_TWO']).each { env ->
        def file=new File(System.getenv(env))
        def ext=file.name.toLowerCase().endsWith('.png')?'png':'jpeg'
        part(count?'image':'photos')
        put('; filename="'+env+'.'+ext+'"\r\nContent-Type: image/'+ext+'\r\n\r\n')
        Files.copy(file.toPath(),body)
        put('\r\n')
    }
    put('--'+boundary+'--\r\n')
    def result=json(send(api(count?jobs:'http://127.0.0.1:8084/api/varieties/predict').header('Content-Type','multipart/form-data; boundary='+boundary).POST(ofByteArray(body.toByteArray())),count?202:200))
    if(count) vars.put('job',UUID.fromString(result.id).toString())
    else if(!result.variety || result.confidence==null || result.parcelId!=parcel) throw new IOException('prediction')
    else SampleResult.responseMessage=result.variety+' '+result.confidence
} catch(Exception | AssertionError e){
    SampleResult.successful=false
    SampleResult.responseMessage=e.class.simpleName+' line '+e.stackTrace.find{it.fileName?.endsWith('.groovy')}?.lineNumber
}


