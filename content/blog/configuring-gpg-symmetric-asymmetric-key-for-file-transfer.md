---
title: "Configuring GPG"
date: 2017-08-12
draft: false
description: "Files sent between organizations often hold sensitive data, so they should be unreadable to anyone but the receiver. Here I encrypt files with GPG in two ways, with a shared passphrase and with a public/private key pair, and explain what each side has to do."
---

### Symmetric key encryption 
1. Create a sample text file which will be encrypted;

        # echo Plain Text > input.txt
        
        # cat input.txt 
        Plain Text

2. Encrypt `input.txt` file;

        # gpg -c input.txt
        gpg: directory `/home/user1/.gnupg' created
        gpg: new configuration file `/home/user1/.gnupg/gpg.conf' created
        gpg: WARNING: options in `/home/user1/.gnupg/gpg.conf' are not yet active during this run

    It will ask for a passphrase. The encryption key is made from this passphrase and it is not stored anywhere, so if you lose the passphrase, you cannot decrypt the file. If you are using GPG for the first time on this server, it will also create an empty keyring;

        gpg: keyring `/home/user1/.gnupg/pubring.gpg' created

    The keyring and the configuration are located here;
        
        # ls ~/.gnupg/
        gpg.conf  private-keys-v1.d  pubring.gpg  random_seed  S.gpg-agent

3. The encrypted file will have `.gpg` extension. Check if the file is encrypted;

        # cat input.txt.gpg 
        �g�E|u�X��+R��l��*�u����t       �Cy��
        ���rg�s�6d

    Now you can send this file and only someone who knows the passphrase can decrypt it. Share the passphrase in a different way than the file, for example by phone.

4. To decrypt the file, do the following;

        # gpg -o output.txt input.txt.gpg 
        gpg: CAST5 encrypted data
        gpg: encrypted with 1 passphrase
        gpg: WARNING: message was not integrity protected

    The output shows that GPG 2.0.22 used CAST5, an old cipher, and that GPG cannot tell if the file was changed on the way. To avoid both, encrypt with AES256 in step 2;

        # gpg --cipher-algo AES256 --force-mdc -c input.txt

5. To verify if the file has decrypted correct, do the following;  

        # cat output.txt
        Plain Text

---

### Asymmetric Key encryption 
In a file transfer, the receiver creates the key pair (step 1) and sends the public key to the sender (step 5). The sender imports it and encrypts the file with it (step 3), and the receiver decrypts the file with the private key (step 4). The private key never leaves the receiver.

1. To use asymmetric encryption, we first need to create a public-private key pair. Run the following to create a pair;

        # gpg --gen-key
        gpg (GnuPG) 2.0.22; Copyright (C) 2013 Free Software Foundation, Inc.
        This is free software: you are free to change and redistribute it.
        There is NO WARRANTY, to the extent permitted by law.

        Please select what kind of key you want:
           (1) RSA and RSA (default)
           (2) DSA and Elgamal
           (3) DSA (sign only)
           (4) RSA (sign only)
        Your selection? 1
        RSA keys may be between 1024 and 4096 bits long.
        What keysize do you want? (2048) 
        Requested keysize is 2048 bits
        Please specify how long the key should be valid.
                 0 = key does not expire
              <n>  = key expires in n days
              <n>w = key expires in n weeks
              <n>m = key expires in n months
              <n>y = key expires in n years
        Key is valid for? (0) 0
        Key does not expire at all
        Is this correct? (y/N) y

        GnuPG needs to construct a user ID to identify your key.

        Real name: user1
        Email address: user1@example.com
        Comment: 
        You selected this USER-ID:
            "user1 <user1@example.com>"

        Change (N)ame, (C)omment, (E)mail or (O)kay/(Q)uit? O
        You need a Passphrase to protect your secret key.

    At this point it will ask for a passphrase. This is the passphrase which you will use to decrypt encrypted files send to you along with your private key. You should not share this passphrase and private key with anyone.

        We need to generate a lot of random bytes. It is a good idea to perform
        some other action (type on the keyboard, move the mouse, utilize the
        disks) during the prime generation; this gives the random number
        generator a better chance to gain enough entropy.
        We need to generate a lot of random bytes. It is a good idea to perform
        some other action (type on the keyboard, move the mouse, utilize the
        disks) during the prime generation; this gives the random number
        generator a better chance to gain enough entropy.
        gpg: /home/user1/.gnupg/trustdb.gpg: trustdb created
        gpg: key C56171B8 marked as ultimately trusted
        public and secret key created and signed.

        gpg: checking the trustdb
        gpg: 3 marginal(s) needed, 1 complete(s) needed, PGP trust model
        gpg: depth: 0  valid:   1  signed:   0  trust: 0-, 0q, 0n, 0m, 0f, 1u
        pub   2048R/C56171B8 2017-08-10   
              Key fingerprint = 148D B70C 7D30 5DED 6EDC  FB54 F90F 870A C561 71B8
        uid                  user1 <user1@example.com>
        sub   2048R/78C8F6D8 2017-08-10   

    The newly created pair is located here;
    
        # ls ~/.gnupg/
        gpg.conf  private-keys-v1.d  pubring.gpg  pubring.gpg~  random_seed  secring.gpg  S.gpg-agent  trustdb.gpg

2. To see all the GPG keys;

        # gpg --list-keys
        /home/user1/.gnupg/pubring.gpg
        -----------------------------------
        pub   2048R/C56171B8 2017-08-10   
        uid                  user1 <user1@example.com>
        sub   2048R/78C8F6D8 2017-08-10   

3. If you are the sender, import the public key of the receiver first. Compare the fingerprint with the receiver over the phone or in person, so that you know the key is really theirs;

        # gpg --import public_key.asc
        # gpg --fingerprint user1@example.com

    To encrypt `input.txt` with the public key, do the following;

        # gpg --encrypt --recipient user1@example.com input.txt

4. To decrypt a file using your private key and passphrase, do the following;

        # gpg --output output.txt --decrypt input.txt.gpg 

        You need a passphrase to unlock the secret key for
        user: "user1 <user1@example.com>"
        2048-bit RSA key, ID 78C8F6D8, created 2017-08-10   (main key ID C56171B8)

        gpg: encrypted with 2048-bit RSA key, ID 78C8F6D8, created 2017-08-10   
              "user1 <user1@example.com>"

5. If you want to export your public key, do the following; 

        # gpg --armor --output public_key.asc --export 'user1@example.com'

6. If you want to export your private key for backup purposes or anything else, do the following;  

        # gpg --armor --output private_key.asc --export-secret-keys 'user1@example.com'

    Keep this file offline in a safe place. Anyone who has it and the passphrase can decrypt your files.

7. To check when the key will expire;  

        # gpg --edit-key user1@example.com
        gpg (GnuPG) 2.0.22; Copyright (C) 2013 Free Software Foundation, Inc.
        This is free software: you are free to change and redistribute it.
        There is NO WARRANTY, to the extent permitted by law.

        Secret key is available.

        pub  2048R/C56171B8  created: 2017-08-10  expires: never       usage: SC  
                             trust: ultimate      validity: ultimate
        sub  2048R/78C8F6D8  created: 2017-08-10  expires: never       usage: E   
        [ultimate] (1). user1 user1@example.com

8. To check all contents of the public key ring;

        # gpg --check-sigs
        /home/user1/.gnupg/pubring.gpg
        -----------------------------------
        pub   2048R/C56171B8 2017-08-10   
        uid                  user1 <user1@example.com>
        sig!3        C56171B8 2017-08-10  user1 <user1@example.com>
        sub   2048R/78C8F6D8 2017-08-10  
        sig!         C56171B8 2017-08-10  user1 user1@example.com

9. To check all contents of the private key ring;

        # gpg --list-secret-keys
        /home/user1/.gnupg/secring.gpg
        -----------------------------------
        sec   2048R/C56171B8 2017-08-10  
        uid                  user1 <user1@example.com>
        ssb   2048R/78C8F6D8 2017-08-10  

