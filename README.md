# City Drive

หน้าจอขับรถจาก GPS มีโมเดลรถ 3 มิติ และเตือนกล้องความเร็ว ใช้โค้ดชุดเดียวกันทั้ง iPhone (เว็บแอพ) และ Android (`city-drive.apk`)

- `index.html` หน้าจอ, `trip.js` การคำนวณทริปและกล้อง, `car.js` โมเดลรถ
- `node update-cameras.js` ดึงพิกัดกล้องล่าสุดลง `cameras.json`
- `bash android/build.sh` สร้าง APK ต้องเก็บ `android/key.jks` ไว้ ไม่อย่างนั้นจะอัปเดตทับแอพเดิมไม่ได้
- iPhone ต้องเปิดจากเว็บที่เป็น https จึงจะใช้ GPS ได้

ข้อมูลกล้องที่มากับแอพ: [MapAtlas Camera Index](https://mapatlas.eu) (CC BY 4.0) ฉบับ 21 พ.ค. 2024 รวมจุดซ้ำและตัดความเร็ว 140 ที่ผิดออก เสริมด้วย © OpenStreetMap contributors (ODbL) เมื่อโหลดได้ เหตุการณ์สดและด่าน: [iTIC Foundation / Longdo Traffic](https://itic.longdo.com/opendata/) (CC BY 4.0)

 โมเดล 3 มิติใช้ three.js (MIT)

`city.bin` ดัดแปลงจาก [Honda City RS](https://sketchfab.com/3d-models/honda-city-rs-1d5a7dc0b3674e779bf88afdd2f4fd46) โดย 3DHA (https://sketchfab.com/howtodrwcars) สัญญาอนุญาต [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) ตัดพื้นผิวออก แยกชิ้นส่วน และจัดล้อใหม่ด้วย `tools/convert-city.py`

## แจ้งด่านร่วมกัน

รายงานเก็บใน Firestore ของ Firebase ชื่อ `checkpoints` แต่ละรายการมีแค่พิกัด เวลา และบอกว่ามีหรือไม่มีด่าน แสดง 3 ชั่วโมง ใส่ `projectId` และ `apiKey` ใน `config.js` และเผยแพร่กฎใน `firestore.rules` ถ้า `config.js` ว่าง ปุ่มแจ้งด่านจะซ่อนอยู่

ตัวหนังสือ Kanit, Chakra Petch และ K2D (SIL Open Font License 1.1, ดู `fonts/OFL-*.txt`)
